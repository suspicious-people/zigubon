"""
파이프라인 run별 hot_score 변화 모니터링 HTML 리포트 생성.

- 국가별 단일 HTML 파일에 run 기록이 누적됨 (최신 run이 맨 위)
- 동반 JSON 파일에 raw 데이터 저장 (최대 MAX_HISTORY run)
- 이전/이번 TOP 10 비교, 공식, 며칠 지속, 이슈 lifecycle 가이드 포함
"""
import json
import logging
import os
from datetime import datetime, timezone

logger = logging.getLogger("ai_service")

_REPORTS_BASE = os.path.normpath(
    os.path.join(os.path.dirname(__file__), "..", "..", "reports")
)
MAX_HISTORY = 30


# ── 유틸 ─────────────────────────────────────────────────────────────────────

def _days_since(iso_str) -> int | None:
    if not iso_str:
        return None
    try:
        fda = datetime.fromisoformat(iso_str)
        if fda.tzinfo is None:
            fda = fda.replace(tzinfo=timezone.utc)
        return max(1, (datetime.now(timezone.utc) - fda).days + 1)
    except Exception:
        return None


# ── DB 조회 ──────────────────────────────────────────────────────────────────

def _fetch_articles(cur, issue_ids: list[str]) -> dict[str, list[dict]]:
    if not issue_ids:
        return {}
    placeholders = ",".join(["%s::uuid"] * len(issue_ids))
    cur.execute(
        f"""
        SELECT ia.issue_id::text, a.original_title, a.url, a.published_at,
               COALESCE(ns.name, '—')
        FROM issue_articles ia
        JOIN articles a ON a.id = ia.article_id
        LEFT JOIN news_sources ns ON ns.id = a.source_id
        WHERE ia.issue_id IN ({placeholders})
        ORDER BY ia.issue_id, a.published_at DESC
        """,
        issue_ids,
    )
    result: dict[str, list[dict]] = {iid: [] for iid in issue_ids}
    counts: dict[str, int] = {}
    for r in cur.fetchall():
        iid = r[0]
        if iid not in result:
            continue
        counts[iid] = counts.get(iid, 0) + 1
        if counts[iid] > 20:
            continue
        result[iid].append({
            "t": r[1] or "—",
            "u": r[2] or "",
            "d": r[3].strftime("%m/%d %H:%M") if r[3] else "—",
            "s": r[4],
        })
    return result


def _fetch_prev_top10(cur, run_id: int, country_id: int) -> list[dict]:
    cur.execute(
        """
        SELECT prt.rank, ROUND(prt.hot_score::numeric, 1), prt.article_count,
               i.title_ko, i.id::text
        FROM pipeline_run_top_issues prt
        JOIN issues i ON i.id = prt.issue_id
        WHERE prt.pipeline_run_id = (
            SELECT MAX(pr.id) FROM pipeline_runs pr
            WHERE pr.id < %s AND pr.status = 'COMPLETED'
        ) AND prt.country_id = %s
        ORDER BY prt.rank
        """,
        (run_id, country_id),
    )
    return [
        {"rank": r[0], "hs": float(r[1] or 0), "cnt": r[2] or 0,
         "title": r[3] or "—", "id": r[4]}
        for r in cur.fetchall()
    ]


def _fetch_curr_top10(cur, run_id: int, country_id: int) -> list[dict]:
    cur.execute(
        """
        SELECT prt.rank, ROUND(prt.hot_score::numeric, 1), prt.article_count,
               i.title_ko, i.id::text
        FROM pipeline_run_top_issues prt
        JOIN issues i ON i.id = prt.issue_id
        WHERE prt.pipeline_run_id = %s AND prt.country_id = %s
        ORDER BY prt.rank
        """,
        (run_id, country_id),
    )
    return [
        {"rank": r[0], "hs": float(r[1] or 0), "cnt": r[2] or 0,
         "title": r[3] or "—", "id": r[4]}
        for r in cur.fetchall()
    ]


# ── 진입점 ────────────────────────────────────────────────────────────────────

def generate_monitor_html(
    run_id: int,
    country_name: str,
    country_id: int,
    active_before: list[dict],
    updated_issues: list[dict],
    new_issues: list[dict],
    cur,
) -> None:
    if not country_id:
        return

    prev_top10 = _fetch_prev_top10(cur, run_id, country_id)
    curr_top10 = _fetch_curr_top10(cur, run_id, country_id)

    # first_detected_at 맵 (id → ISO string)
    fda_map = {iss["id"]: iss.get("first_detected_at") for iss in active_before}

    # 감쇠만 된 이슈 (active_before 중 이번 run에서 업데이트 안 된 것)
    updated_ids = {u["id"] for u in updated_issues}
    decayed = [
        {
            "id": iss["id"],
            "title": iss["title"] or "—",
            "old_hs": round(iss["hot_score"], 2),
            "new_hs": round(0.37 * iss["hot_score"], 2),
            "cnt": iss["article_count"],
            "days": _days_since(iss.get("first_detected_at")),
        }
        for iss in active_before if iss["id"] not in updated_ids
    ]

    # updated_issues / new_issues에 days 추가
    updated_with_days = [
        {**u, "days": _days_since(fda_map.get(u["id"]))}
        for u in updated_issues
    ]
    new_with_days = [
        {**n, "days": 1}
        for n in new_issues
    ]

    # 기사 목록 조회
    all_ids = list({
        *(u["id"] for u in updated_issues),
        *(d["id"] for d in decayed),
        *(n["id"] for n in new_issues if n.get("id")),
    })
    articles = _fetch_articles(cur, all_ids)

    run_dict = {
        "run_id": run_id,
        "ts": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "summary": {
            "updated": len([u for u in updated_issues if not u.get("resolved")]),
            "new": len(new_issues),
            "resolved": len([u for u in updated_issues if u.get("resolved")]),
            "decayed": len(decayed),
        },
        "prev_top10": prev_top10,
        "curr_top10": curr_top10,
        "updated": updated_with_days,
        "decayed": decayed,
        "new_issues": new_with_days,
        "articles": articles,
    }

    os.makedirs(_REPORTS_BASE, exist_ok=True)
    json_path = os.path.join(_REPORTS_BASE, f"{country_name}_monitor.json")

    history: list[dict] = []
    if os.path.exists(json_path):
        try:
            with open(json_path, "r", encoding="utf-8") as f:
                history = json.load(f)
        except Exception:
            history = []

    # 동일 run_id 덮어쓰기 방지 후 최신 순 정렬
    history = [run_dict] + [r for r in history if r["run_id"] != run_id]
    history = history[:MAX_HISTORY]

    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(history, f, ensure_ascii=False, default=str)

    html_path = os.path.join(_REPORTS_BASE, f"{country_name}_monitor.html")
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(_build_html(country_name, history))

    logger.info("[monitor] %s 누적 저장 (run #%d, 총 %d개): %s",
                country_name, run_id, len(history), html_path)


# ── HTML 생성 ─────────────────────────────────────────────────────────────────

def _build_html(country_name: str, history: list[dict]) -> str:
    runs_json = json.dumps(history, ensure_ascii=False, default=str)
    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<title>{country_name} HOT SCORE 히스토리</title>
<style>
*{{box-sizing:border-box;margin:0;padding:0}}
body{{font-family:'Segoe UI',sans-serif;background:#f0f2f7;color:#1e2340;min-height:100vh}}
#hdr{{background:#fff;border-bottom:1px solid #dce0ec;padding:10px 20px;display:flex;align-items:center;gap:12px;position:sticky;top:0;z-index:100;box-shadow:0 2px 6px rgba(0,0,0,.08)}}
#hdr h1{{font-size:.95rem;font-weight:700;color:#2a3a90}}
.hdr-sub{{font-size:.72rem;color:#8890b8;margin-left:auto}}
#main{{max-width:1200px;margin:20px auto;padding:0 16px}}
.guide-block{{background:#fff;border-radius:10px;border:1px solid #dce0ec;margin-bottom:16px;overflow:hidden}}
.guide-hd{{padding:11px 18px;display:flex;align-items:center;gap:10px;cursor:pointer;user-select:none;background:#f6f7fc;transition:background .12s}}
.guide-hd:hover{{background:#eef0fa}}
.guide-hd-title{{font-size:.82rem;font-weight:700;color:#4050b0}}
.guide-body{{display:none;padding:16px 20px 20px}}
.guide-body.open{{display:block}}
.guide-grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-top:4px}}
.guide-card{{background:#f8f9fd;border:1px solid #e4e8f6;border-radius:8px;padding:13px 15px}}
.guide-card-title{{font-size:.73rem;font-weight:800;color:#4050b0;margin-bottom:8px;display:flex;align-items:center;gap:6px}}
.guide-formula{{font-family:monospace;font-size:.78rem;background:#fff;border:1px solid #d0d6f0;border-radius:5px;padding:7px 10px;margin:6px 0;color:#2a3260;line-height:1.6}}
.guide-formula b{{color:#2563eb}}
.gp{{display:flex;gap:8px;align-items:baseline;padding:3px 0;font-size:.74rem;border-bottom:1px solid #eceef8}}
.gp:last-child{{border-bottom:none}}
.gp-k{{font-family:monospace;font-weight:700;color:#4050b0;min-width:72px;flex-shrink:0}}
.gp-v{{color:#4a5270;line-height:1.4}}
.lc-row{{display:flex;align-items:center;gap:6px;padding:5px 0;font-size:.75rem;border-bottom:1px solid #eceef8}}
.lc-row:last-child{{border-bottom:none}}
.lc-s{{font-size:.65rem;font-weight:700;padding:2px 8px;border-radius:7px;flex-shrink:0;min-width:60px;text-align:center}}
.lc-active{{background:#d1fae5;color:#065f46}}
.lc-inactive{{background:#f1f5f9;color:#475569}}
.lc-resolved{{background:#fee2e2;color:#dc2626}}
.lc-arrow{{color:#c0c8e0}}
.lc-desc{{color:#4a5270;line-height:1.4}}
.decay-ex{{font-family:monospace;font-size:.72rem;color:#64748b;background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:5px 9px;margin-top:6px;line-height:1.7}}
.run-block{{background:#fff;border-radius:10px;border:1px solid #dce0ec;margin-bottom:12px;overflow:hidden}}
.run-hd{{padding:12px 18px;display:flex;align-items:center;gap:10px;cursor:pointer;user-select:none;transition:background .12s}}
.run-hd:hover{{background:#f4f6fd}}
.run-hd.open{{background:#f0f3ff;border-bottom:2px solid #c7d0f8}}
.run-num{{font-size:.9rem;font-weight:800;color:#2a3a90;min-width:64px}}
.run-ts{{font-size:.75rem;color:#7880b8}}
.run-chips{{display:flex;gap:6px;margin-left:12px;flex-wrap:wrap}}
.chip{{font-size:.62rem;font-weight:700;padding:2px 8px;border-radius:8px;white-space:nowrap}}
.chip-up{{background:#dbeafe;color:#1d4ed8}}
.chip-new{{background:#d1fae5;color:#059669}}
.chip-resolved{{background:#fee2e2;color:#dc2626}}
.chip-decay{{background:#f1f5f9;color:#64748b}}
.run-tog{{margin-left:auto;font-size:.75rem;color:#a0a8d0;font-weight:700}}
.run-body{{display:none;padding:14px 18px 18px}}
.run-body.open{{display:block}}
.sec{{background:#f8f9fd;border-radius:8px;border:1px solid #e4e8f4;margin-bottom:14px;overflow:hidden}}
.sec-hd{{padding:9px 14px;font-size:.78rem;font-weight:700;color:#5060c0;background:#f0f2fc;border-bottom:1px solid #e4e8f4;display:flex;align-items:center;gap:7px}}
.sec-body{{padding:10px 14px}}
.cnt-badge{{font-size:.62rem;color:#7880a8;background:#e4e8f4;padding:1px 6px;border-radius:6px;flex-shrink:0}}
.top-grid{{display:grid;grid-template-columns:1fr 1fr;gap:14px}}
.col-lbl{{font-size:.7rem;font-weight:700;color:#7880b8;margin-bottom:7px;text-transform:uppercase;letter-spacing:.04em;padding-bottom:5px;border-bottom:1px solid #e4e8f4}}
.prev-item{{display:flex;align-items:center;gap:7px;padding:5px 8px;border-radius:5px;margin-bottom:3px;background:#f4f6fb;font-size:.76rem}}
.prev-rank{{font-size:.66rem;font-weight:700;color:#b0b8d8;min-width:20px}}
.prev-title{{flex:1;color:#8890b8;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}}
.prev-hs{{font-size:.68rem;color:#b0b8d8;flex-shrink:0}}
.curr-item{{border:1px solid #e0e4f0;border-radius:7px;margin-bottom:5px;overflow:hidden}}
.curr-item.is-new{{border-color:#86efac}}
.curr-item.is-up{{border-color:#93c5fd}}
.curr-item.is-down{{border-color:#fca5a5}}
.cr1{{display:flex;align-items:center;gap:6px;padding:6px 9px 2px}}
.cr2{{padding:2px 9px 6px;display:flex;align-items:center;gap:8px}}
.curr-rank{{font-size:.78rem;font-weight:800;color:#2a3260;min-width:22px}}
.curr-title{{flex:1;font-size:.78rem;font-weight:600;color:#2a3260;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}}
.db{{font-size:.6rem;font-weight:700;padding:1px 5px;border-radius:4px;flex-shrink:0}}
.db-up{{background:#dbeafe;color:#1d4ed8}}
.db-down{{background:#fee2e2;color:#dc2626}}
.db-same{{background:#f1f5f9;color:#64748b}}
.db-new{{background:#d1fae5;color:#059669}}
.fi{{font-size:.63rem;font-family:monospace;color:#5868a0;background:#eef0fa;padding:2px 7px;border-radius:4px;flex-shrink:0}}
.dp{{font-size:.68rem;font-weight:700}}
.dp-pos{{color:#059669}}
.dp-neg{{color:#ef4444}}
.days-b{{font-size:.6rem;padding:1px 6px;border-radius:8px;flex-shrink:0;white-space:nowrap}}
.issue-card{{border:1px solid #e0e4f0;border-radius:7px;margin-bottom:6px;overflow:hidden}}
.issue-hd{{padding:8px 12px;display:flex;align-items:center;gap:7px;cursor:pointer;background:#fafbfd;transition:background .1s;user-select:none}}
.issue-hd:hover{{background:#f2f4fb}}
.issue-title{{flex:1;font-size:.8rem;font-weight:600;color:#2a3260;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}}
.issue-body{{padding:9px 13px 11px;background:#fff;border-top:1px solid #eaecf4;display:none}}
.issue-body.open{{display:block}}
.badge{{font-size:.61rem;font-weight:700;padding:2px 7px;border-radius:7px;flex-shrink:0;white-space:nowrap}}
.b-resolved{{background:#fee2e2;color:#dc2626}}
.b-updated{{background:#fef3c7;color:#d97706}}
.b-decayed{{background:#f1f5f9;color:#64748b}}
.b-new{{background:#d1fae5;color:#059669}}
.hs-row{{display:flex;align-items:center;gap:6px;margin-bottom:4px}}
.hs-old{{font-size:.78rem;color:#9098c0}}
.hs-arrow{{color:#c0c8e0}}
.hs-new{{font-size:.86rem;font-weight:700}}
.hs-up{{color:#059669}}
.hs-down{{color:#ef4444}}
.formula{{font-size:.66rem;color:#8890b8;background:#f4f6fc;padding:3px 8px;border-radius:4px;display:inline-block;margin-bottom:7px;font-family:monospace}}
.art-list{{margin-top:5px}}
.art-item{{display:flex;gap:6px;padding:4px 0;border-bottom:1px solid #f0f2f8;font-size:.72rem}}
.art-item:last-child{{border-bottom:none}}
.art-t{{flex:1;color:#2a3260}}
.art-t a{{color:inherit;text-decoration:none}}
.art-t a:hover{{text-decoration:underline;color:#4a5ac0}}
.art-m{{color:#9098c0;flex-shrink:0;white-space:nowrap}}
.tog{{font-size:.66rem;color:#a0a8c8;flex-shrink:0}}
.empty{{color:#a0a8c8;font-size:.76rem;padding:4px 0}}
@media(max-width:720px){{.top-grid{{grid-template-columns:1fr}}}}
</style>
</head>
<body>
<div id="hdr">
  <h1>🌡️ {country_name} HOT SCORE 히스토리</h1>
  <span class="hdr-sub">파이프라인 실행마다 자동 누적 · 최근 {len(history)}개 run</span>
</div>
<div id="main"></div>
<script>
const RUNS={runs_json};

function esc(s){{return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}}
function tog(id){{
  const b=document.getElementById(id),t=document.getElementById(id+'_t');
  const o=b.classList.toggle('open');
  if(t)t.textContent=o?'▾':'▸';
}}
function toggleRun(rid){{
  const body=document.getElementById('rb'+rid),hd=document.getElementById('rh'+rid);
  const o=body.classList.toggle('open');
  hd.classList.toggle('open',o);
  hd.querySelector('.run-tog').textContent=o?'▼':'▶';
}}
function toggleGuide(){{
  const b=document.getElementById('guide_body'),t=document.getElementById('guide_tog');
  const o=b.classList.toggle('open');
  t.textContent=o?'▼ 접기':'▶ 펼치기';
}}
function daysBadge(days){{
  if(days==null)return '';
  const[c,b]=days<=3?['#2563eb','#dbeafe']:days<=7?['#7c3aed','#ede9fe']:days<=14?['#0f766e','#ccfbf1']:['#9ca3af','#f3f4f6'];
  return `<span class="days-b" style="background:${{b}};color:${{c}}">${{days}}일째</span>`;
}}
function arts(R,id){{
  const list=(R.articles||{{}})[id]||[];
  if(!list.length)return '<div class="empty">기사 없음</div>';
  return '<div class="art-list">'+list.map(a=>
    `<div class="art-item"><span class="art-t">${{a.u?`<a href="${{esc(a.u)}}" target="_blank">${{esc(a.t)}}</a>`:esc(a.t)}}</span><span class="art-m">${{esc(a.s)}} | ${{esc(a.d)}}</span></div>`
  ).join('')+'</div>';
}}

function renderCurrItem(R,it,uMap,dMap,nMap,pMap){{
  const pr=pMap[it.id],u=uMap[it.id],dc=dMap[it.id],nw=nMap[it.id];
  let dHtml='',cls='';
  if(!pr){{dHtml=`<span class="db db-new">NEW</span>`;cls='is-new';}}
  else{{const d=pr-it.rank;if(d>0){{dHtml=`<span class="db db-up">▲${{d}}</span>`;cls='is-up';}}else if(d<0){{dHtml=`<span class="db db-down">▼${{Math.abs(d)}}</span>`;cls='is-down';}}else{{dHtml=`<span class="db db-same">—</span>`;}}}}
  let fHtml='',dpHtml='';
  if(u){{fHtml=`<span class="fi">0.37×${{u.old_hs.toFixed(1)}} + 0.63×${{u.new_arts_count}} = ${{u.new_hs.toFixed(1)}}</span>`;const d=u.new_hs-u.old_hs;dpHtml=`<span class="dp ${{d>=0?'dp-pos':'dp-neg'}}">${{d>=0?'+':''}}${{d.toFixed(1)}}</span>`;}}
  else if(dc){{fHtml=`<span class="fi">0.37×${{dc.old_hs.toFixed(1)}} = ${{dc.new_hs.toFixed(1)}} (감쇠)</span>`;const d=dc.new_hs-dc.old_hs;dpHtml=`<span class="dp dp-neg">${{d.toFixed(1)}}</span>`;}}
  else if(nw){{fHtml=`<span class="fi">신규: ${{nw.article_count}}건 → ${{(nw.hs||nw.article_count).toFixed(1)}}</span>`;dpHtml=`<span class="dp dp-pos">NEW</span>`;}}
  const days=(u||dc||nw||{{}}).days;
  const hc=cls==='is-up'?'#1d4ed8':cls==='is-down'?'#dc2626':cls==='is-new'?'#059669':'#d97706';
  return `<div class="curr-item ${{cls}}"><div class="cr1"><span class="curr-rank">#${{it.rank}}</span>${{dHtml}}<span class="curr-title" title="${{esc(it.title)}}">${{esc(it.title)}}</span><span style="font-size:.78rem;font-weight:800;color:${{hc}}">🔥${{it.hs.toFixed(1)}}</span>${{dpHtml}}</div><div class="cr2">${{fHtml}}${{daysBadge(days)}}</div></div>`;
}}

function renderIssueSection(R,prefix){{
  const resolved=R.updated.filter(u=>u.resolved);
  const updated=R.updated.filter(u=>!u.resolved);
  let html='';
  if(resolved.length){{
    html+=`<div class="sec"><div class="sec-hd">🔴 종결된 이슈 <span class="cnt-badge">${{resolved.length}}</span></div><div class="sec-body">`;
    resolved.forEach((u,i)=>{{
      const id=`${{prefix}}_rv${{i}}`;
      html+=`<div class="issue-card"><div class="issue-hd" onclick="tog('${{id}}')"><span class="issue-title">${{esc(u.title)}}</span><span class="badge b-resolved">RESOLVED</span><span class="cnt-badge">+${{u.new_arts_count}}건 후 종결</span>${{daysBadge(u.days)}}<span class="tog" id="${{id}}_t">▸</span></div><div class="issue-body" id="${{id}}"><div class="hs-row"><span class="hs-old">🔥${{u.old_hs.toFixed(1)}}</span><span class="hs-arrow">→</span><span class="hs-new hs-down">${{u.new_hs.toFixed(1)}}</span><span style="font-size:.68rem;color:#dc2626;margin-left:4px;font-weight:700">→ RESOLVED</span></div><div class="formula">0.37 × ${{u.old_hs.toFixed(1)}} + 0.63 × ${{u.new_arts_count}} = ${{u.new_hs.toFixed(1)}}</div>${{arts(R,u.id)}}</div></div>`;
    }});
    html+=`</div></div>`;
  }}
  if(updated.length){{
    html+=`<div class="sec"><div class="sec-hd">🟡 기사 추가된 이슈 <span class="cnt-badge">${{updated.length}}</span></div><div class="sec-body">`;
    updated.forEach((u,i)=>{{
      const id=`${{prefix}}_up${{i}}`,d=u.new_hs-u.old_hs;
      html+=`<div class="issue-card"><div class="issue-hd" onclick="tog('${{id}}')"><span class="issue-title">${{esc(u.title)}}</span><span class="badge b-updated">+${{u.new_arts_count}}건</span><span class="cnt-badge">총 ${{u.total_count}}건</span>${{daysBadge(u.days)}}<span class="tog" id="${{id}}_t">▸</span></div><div class="issue-body" id="${{id}}"><div class="hs-row"><span class="hs-old">🔥${{u.old_hs.toFixed(1)}}</span><span class="hs-arrow">→</span><span class="hs-new ${{d>=0?'hs-up':'hs-down'}}">🔥${{u.new_hs.toFixed(1)}}</span><span class="dp ${{d>=0?'dp-pos':'dp-neg'}}" style="margin-left:4px">(${{d>=0?'+':''}}${{d.toFixed(1)}})</span></div><div class="formula">0.37 × ${{u.old_hs.toFixed(1)}} + 0.63 × ${{u.new_arts_count}} = ${{u.new_hs.toFixed(1)}}</div>${{arts(R,u.id)}}</div></div>`;
    }});
    html+=`</div></div>`;
  }}
  if(R.decayed.length){{
    html+=`<div class="sec"><div class="sec-hd">⬇️ 감쇠만 된 이슈 <span class="cnt-badge">${{R.decayed.length}}</span></div><div class="sec-body">`;
    R.decayed.forEach((u,i)=>{{
      const id=`${{prefix}}_dc${{i}}`,d=u.new_hs-u.old_hs;
      html+=`<div class="issue-card"><div class="issue-hd" onclick="tog('${{id}}')"><span class="issue-title">${{esc(u.title)}}</span><span class="badge b-decayed">감쇠</span><span class="cnt-badge">누적 ${{u.cnt}}건</span>${{daysBadge(u.days)}}<span class="tog" id="${{id}}_t">▸</span></div><div class="issue-body" id="${{id}}"><div class="hs-row"><span class="hs-old">🔥${{u.old_hs.toFixed(1)}}</span><span class="hs-arrow">→</span><span class="hs-new hs-down">🔥${{u.new_hs.toFixed(1)}}</span><span class="dp dp-neg" style="margin-left:4px">(${{d.toFixed(1)}})</span></div><div class="formula">0.37 × ${{u.old_hs.toFixed(1)}} = ${{u.new_hs.toFixed(1)}} (새 기사 없음)</div>${{arts(R,u.id)}}</div></div>`;
    }});
    html+=`</div></div>`;
  }}
  if(R.new_issues.length){{
    html+=`<div class="sec"><div class="sec-hd">🟢 신규 이슈 <span class="cnt-badge">${{R.new_issues.length}}</span></div><div class="sec-body">`;
    R.new_issues.forEach((u,i)=>{{
      const id=`${{prefix}}_nw${{i}}`;
      html+=`<div class="issue-card"><div class="issue-hd" onclick="tog('${{id}}')"><span class="issue-title">${{esc(u.title)}}</span><span class="badge b-new">신규</span><span class="cnt-badge">${{u.article_count}}건</span>${{daysBadge(u.days)}}<span class="tog" id="${{id}}_t">▸</span></div><div class="issue-body" id="${{id}}"><div class="hs-row"><span class="hs-new hs-up">🔥${{(u.hs||u.article_count).toFixed(1)}}</span></div><div class="formula">신규 이슈: ${{u.article_count}}건 → hot_score = ${{(u.hs||u.article_count).toFixed(1)}}</div>${{arts(R,u.id)}}</div></div>`;
    }});
    html+=`</div></div>`;
  }}
  return html;
}}

function renderRun(R,isFirst){{
  const s=R.summary||{{}};
  const chips=[
    s.updated?`<span class="chip chip-up">업데이트 ${{s.updated}}</span>`:'',
    s.new?`<span class="chip chip-new">신규 ${{s.new}}</span>`:'',
    s.resolved?`<span class="chip chip-resolved">RESOLVED ${{s.resolved}}</span>`:'',
    s.decayed?`<span class="chip chip-decay">감쇠 ${{s.decayed}}</span>`:''
  ].filter(Boolean).join('');

  const uMap={{}},dMap={{}},nMap={{}},pMap={{}};
  R.updated.forEach(u=>uMap[u.id]=u);
  R.decayed.forEach(d=>dMap[d.id]=d);
  R.new_issues.forEach(n=>nMap[n.id]=n);
  R.prev_top10.forEach(p=>pMap[p.id]=p.rank);

  const top10=`<div class="sec"><div class="sec-hd">📊 TOP 10 비교</div><div class="sec-body"><div class="top-grid"><div><div class="col-lbl">이전 Run</div>${{R.prev_top10.map(it=>`<div class="prev-item"><span class="prev-rank">#${{it.rank}}</span><span class="prev-title" title="${{esc(it.title)}}">${{esc(it.title)}}</span><span class="prev-hs">🔥${{it.hs.toFixed(1)}}</span></div>`).join('')}}</div><div><div class="col-lbl">이번 Run — 공식 · 순위변화 · 지속일</div>${{R.curr_top10.map(it=>renderCurrItem(R,it,uMap,dMap,nMap,pMap)).join('')}}</div></div></div></div>`;

  return `<div class="run-block"><div class="run-hd ${{isFirst?'open':''}}" id="rh${{R.run_id}}" onclick="toggleRun(${{R.run_id}})"><span class="run-num">Run #${{R.run_id}}</span><span class="run-ts">${{R.ts}}</span><div class="run-chips">${{chips}}</div><span class="run-tog">${{isFirst?'▼':'▶'}}</span></div><div class="run-body ${{isFirst?'open':''}}" id="rb${{R.run_id}}">${{top10}}${{renderIssueSection(R,'r'+R.run_id)}}</div></div>`;
}}

const GUIDE=`<div class="guide-block"><div class="guide-hd" onclick="toggleGuide()"><span class="guide-hd-title">📖 HOT SCORE 공식 · 파라미터 · 감쇠 규칙 · Lifecycle</span><span style="margin-left:auto;font-size:.72rem;color:#9098c0" id="guide_tog">▶ 펼치기</span></div><div class="guide-body" id="guide_body"><div class="guide-grid"><div class="guide-card"><div class="guide-card-title">🔢 HOT SCORE 계산 공식</div><div class="guide-formula">new_hs = <b>α</b> × prev_hs + (<b>1−α</b>) × new_articles</div><div style="font-size:.72rem;color:#7880b8;margin-bottom:6px">EMA (지수 이동 평균) 방식</div><div class="gp"><span class="gp-k">α</span><span class="gp-v">0.37 — 이전 점수 유지 비율 (감쇠율)</span></div><div class="gp"><span class="gp-k">1−α</span><span class="gp-v">0.63 — 신규 기사 수 반영 비율</span></div><div class="gp"><span class="gp-k">prev_hs</span><span class="gp-v">직전 run 저장 hot_score</span></div><div class="gp"><span class="gp-k">new_arts</span><span class="gp-v">이번 run 새로 배정된 기사 수</span></div><div style="font-size:.68rem;color:#a0a8c8;margin-top:8px">※ 신규 이슈는 hot_score = 기사 수 (초기값)</div></div><div class="guide-card"><div class="guide-card-title">⬇️ 감쇠 규칙</div><div style="font-size:.74rem;color:#4a5270;margin-bottom:8px">파이프라인 시작 시 <b>모든 ACTIVE 이슈</b>에 bulk decay 적용</div><div class="guide-formula">UPDATE issues<br>SET hot_score = <b>0.37</b> × hot_score<br>WHERE status = 'ACTIVE'</div><div class="decay-ex">새 기사 없는 이슈:<br>74.2 → 0.37 × 74.2 = <span style="color:#ef4444;font-weight:700">27.5</span><br><br>새 기사 19건 이슈:<br>87.4 → 0.37×87.4 + 0.63×19 = <span style="color:#059669;font-weight:700">99.3</span></div><div style="font-size:.68rem;color:#a0a8c8;margin-top:8px">※ 기사 없으면 매 run마다 63% 감소</div></div><div class="guide-card"><div class="guide-card-title">⚙️ 주요 파라미터</div><div class="gp"><span class="gp-k">α = 0.37</span><span class="gp-v">감쇠율</span></div><div class="gp"><span class="gp-k">min 3건</span><span class="gp-v">이슈 생성 최소 기사 수</span></div><div class="gp"><span class="gp-k">TOP 10</span><span class="gp-v">hot_score 상위 10개 DB 스냅샷</span></div><div class="gp"><span class="gp-k">임계값</span><span class="gp-v">ko 0.78 / en 0.80 / ja 0.82 / zh 0.80 / ar 0.82</span></div><div class="gp"><span class="gp-k">임계값</span><span class="gp-v">pt/ru/no 0.75 (코사인 유사도)</span></div><div class="gp"><span class="gp-k">7일 범위</span><span class="gp-v">프론트 노출 기준 (최근 7일 ACTIVE)</span></div><div style="font-size:.68rem;color:#a0a8c8;margin-top:8px">※ 기사 없으면 7일 후 자동 RESOLVED</div></div><div class="guide-card"><div class="guide-card-title">♻️ 이슈 Lifecycle</div><div class="lc-row"><span class="lc-s lc-active">ACTIVE</span><span class="lc-arrow">→</span><span class="lc-desc">이슈 생성 시 즉시 설정. 매 run 감쇠+업데이트 반복</span></div><div class="lc-row"><span class="lc-s lc-inactive">INACTIVE</span><span class="lc-arrow">←</span><span class="lc-desc">7일간 새 기사 없음. 자연 소멸 (재점화 시 신규 이슈로 재생성)</span></div><div class="lc-row"><span class="lc-s lc-resolved">RESOLVED</span><span class="lc-arrow">←</span><span class="lc-desc">종결 키워드 감지 → Gemini 확인. 명시적 종결</span></div><div style="font-size:.72rem;color:#7880b8;margin-top:10px;line-height:1.6"><b>RESOLVED 감지 흐름</b><br>① 신규 기사에서 종결 키워드 사전 필터<br>② Gemini에 이슈 제목 + 기사 목록 전달<br>③ 종결 확인 → RESOLVED</div></div></div></div></div>`;

document.getElementById('main').innerHTML = GUIDE + RUNS.map((R,i)=>renderRun(R,i===0)).join('');
</script>
</body>
</html>"""
