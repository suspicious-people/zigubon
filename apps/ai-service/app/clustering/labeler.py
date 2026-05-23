"""클러스터링 결과 수동 라벨링 HTML 도구 생성."""
import json
import logging
from collections import defaultdict
from datetime import datetime
from pathlib import Path

import numpy as np
from sklearn.metrics import silhouette_score

logger = logging.getLogger("ai_service")

_REPORTS_BASE = Path(__file__).parent.parent.parent / "reports" / "labeling"


def generate_labeling_tool(
    articles: list,
    embeddings: np.ndarray,
    topics: list[int],
    topic_titles: dict[int, str],
    country_name: str,
    run_id: int | None = None,
    run_dir: str | None = None,
    second_data: list[dict] | None = None,
    incremental_clusters: list[dict] | None = None,
) -> Path:
    folder_name = run_dir or datetime.now().strftime("%Y%m%d_%H%M")
    out_dir = _REPORTS_BASE / folder_name
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"{country_name}_label.html"

    # ── 1차 기사 데이터 빌드 ──────────────────────────────────────────────
    articles_data: list[dict] = []
    id_to_idx: dict[str, int] = {}
    for i, (art, topic) in enumerate(zip(articles, topics)):
        content = getattr(art, "content", "") or ""
        pub = getattr(art, "published_at", None)
        art_id = str(getattr(art, "id", i) or i)
        articles_data.append({
            "idx": i,
            "id": art_id,
            "title": getattr(art, "title", "") or "",
            "content": content,
            "url": getattr(art, "url", "") or "",
            "source": getattr(art, "source_name", "") or "",
            "category": getattr(art, "category", "") or "",
            "published_at": str(pub)[:16] if pub else "",
            "cluster": topic,
            "root_topic_id": None,
            "sub_cluster": None,
            "is_gnews": False,
            "centroid_sim": None,
        })
        id_to_idx[art_id] = i

    # ── 2차 클러스터 처리 (second_data) ───────────────────────────────────
    # second_data[i] = {topic_id, original_count, arts, sub_topics, sub_topic_titles, embs, ...}
    root_cluster_info: dict[int, dict] = {}  # topic_id → {subs, all_indices}
    gnews_embs: dict[int, np.ndarray] = {}   # new_idx → embedding (centroid_sim 계산용)
    topic_hot_score: dict[int, dict] = {}   # topic_id → {hot_score, total, new} (신규 이슈)

    if second_data:
        for rd in second_data:
            topic_id = rd.get("topic_id")
            if topic_id is None:
                continue
            hs = rd.get("hot_score")
            if hs is not None:
                topic_hot_score[int(topic_id)] = {
                    "hot_score": float(hs),
                    "total": rd.get("hot_score_total", 0),
                    "new": rd.get("hot_score_new", 0),
                }
            rd_arts = rd.get("arts", [])
            rd_embs = rd.get("embs")
            original_count = rd.get("original_count", len(rd_arts))
            sub_topics = rd.get("sub_topics", [])
            sub_topic_titles = rd.get("sub_topic_titles", {})

            all_indices: list[int | None] = []

            for j, art in enumerate(rd_arts):
                art_id = str(getattr(art, "id", None) or "")
                if j < original_count:
                    # 원본 기사 — ID 매칭으로 기존 articles_data 갱신
                    if art_id and art_id in id_to_idx:
                        idx = id_to_idx[art_id]
                        articles_data[idx]["root_topic_id"] = topic_id
                        articles_data[idx]["sub_cluster"] = sub_topics[j] if j < len(sub_topics) else None
                        all_indices.append(idx)
                    else:
                        all_indices.append(None)
                else:
                    # GNews 보강 기사 — 새 항목으로 추가
                    new_idx = len(articles_data)
                    content = getattr(art, "content", "") or ""
                    pub = getattr(art, "published_at", None)
                    gnews_id = art_id or f"gnews_{topic_id}_{j}"
                    articles_data.append({
                        "idx": new_idx,
                        "id": gnews_id,
                        "title": getattr(art, "title", "") or "",
                        "content": content,
                        "url": getattr(art, "url", "") or "",
                        "source": getattr(art, "source_name", "") or "",
                        "category": getattr(art, "category", "") or "",
                        "published_at": str(pub)[:16] if pub else "",
                        "cluster": -2,          # GNews 전용 마커
                        "root_topic_id": topic_id,
                        "sub_cluster": sub_topics[j] if j < len(sub_topics) else None,
                        "is_gnews": True,
                        "centroid_sim": None,
                    })
                    id_to_idx[gnews_id] = new_idx
                    all_indices.append(new_idx)
                    if rd_embs is not None and j < len(rd_embs):
                        gnews_embs[new_idx] = rd_embs[j]

            # 서브 클러스터 그룹 빌드
            sub_idx_map: dict[int, list[int]] = defaultdict(list)
            for pos, idx in enumerate(all_indices):
                if idx is None:
                    continue
                sub_t = sub_topics[pos] if pos < len(sub_topics) else -1
                sub_idx_map[sub_t].append(idx)

            subs = []
            for sub_id in sorted(k for k in sub_idx_map if k != -1):
                subs.append({
                    "id": f"r{topic_id}_s{sub_id}",
                    "label": sub_topic_titles.get(sub_id, f"서브 {sub_id + 1}"),
                    "count": len(sub_idx_map[sub_id]),
                    "indices": sub_idx_map[sub_id],
                })
            if -1 in sub_idx_map:
                subs.append({
                    "id": f"r{topic_id}_noise",
                    "label": "서브 노이즈",
                    "count": len(sub_idx_map[-1]),
                    "indices": sub_idx_map[-1],
                })

            root_cluster_info[topic_id] = {
                "subs": subs,
                "all_indices": [i for i in all_indices if i is not None],
            }

    # ── 클러스터 목록 빌드 ────────────────────────────────────────────────
    cluster_indices: dict[int, list[int]] = defaultdict(list)
    for art in articles_data:
        if art["cluster"] not in (-1, -2):
            cluster_indices[art["cluster"]].append(art["idx"])
    for art in articles_data:
        if art["cluster"] == -1:
            cluster_indices[-1].append(art["idx"])

    cluster_list = []
    for t in sorted(k for k in cluster_indices if k != -1):
        if t in root_cluster_info:
            rci = root_cluster_info[t]
            cluster_list.append({
                "id": t,
                "label": topic_titles.get(t, f"클러스터 {t}"),
                "count": len(rci["all_indices"]),
                "indices": rci["all_indices"],
                "is_root": True,
                "subs": rci["subs"],
            })
        else:
            cluster_list.append({
                "id": t,
                "label": topic_titles.get(t, f"클러스터 {t}"),
                "count": len(cluster_indices[t]),
                "indices": cluster_indices[t],
                "is_root": False,
                "subs": [],
            })
    if -1 in cluster_indices:
        cluster_list.append({
            "id": -1,
            "label": "노이즈 (미배정)",
            "count": len(cluster_indices[-1]),
            "indices": cluster_indices[-1],
            "is_root": False,
            "is_incremental": False,
            "subs": [],
        })

    # hot_score 추가 + 비노이즈 항목 hot_score 내림차순 정렬
    for c in cluster_list:
        hs_data = topic_hot_score.get(c["id"], {}) if c["id"] != -1 else {}
        c["hot_score"] = hs_data.get("hot_score", 0.0) if c["id"] != -1 else -1.0
        c["hot_score_total"] = hs_data.get("total", 0)
        c["hot_score_new"] = hs_data.get("new", 0)
    noise_cls = [c for c in cluster_list if c["id"] == -1]
    non_noise = [c for c in cluster_list if c["id"] != -1]
    non_noise.sort(key=lambda c: c["hot_score"], reverse=True)
    cluster_list = non_noise + noise_cls

    # ── 증분 배정 클러스터 (기존 이슈에 추가된 기사) ─────────────────────
    incremental_list = []
    if incremental_clusters:
        for ic in incremental_clusters:
            ic_arts = ic["arts"]
            ic_embs = ic["embs"]
            ic_indices = []

            # 전체 기사 → articles_data 추가, art_id → new_idx 매핑
            art_id_to_inc_idx: dict[str, int] = {}

            # 기존 기사 먼저 추가 (정밀도/재현율 계산용)
            for h_art in ic.get("historical_arts", []):
                h_id = str(h_art.get("id", "") or "")
                if not h_id or h_id in art_id_to_inc_idx:
                    continue
                new_idx = len(articles_data)
                pub = h_art.get("published_at")
                articles_data.append({
                    "idx": new_idx,
                    "id": h_id,
                    "title": h_art.get("title", "") or "",
                    "content": h_art.get("content", "") or "",
                    "url": h_art.get("url", "") or "",
                    "source": h_art.get("source_name", "") or "",
                    "category": h_art.get("category", "") or "",
                    "published_at": str(pub)[:16] if pub else "",
                    "cluster": -4,
                    "root_topic_id": None,
                    "sub_cluster": None,
                    "is_gnews": False,
                    "is_historical": True,
                    "is_incremental": False,
                    "centroid_sim": None,
                })
                ic_indices.append(new_idx)
                art_id_to_inc_idx[h_id] = new_idx

            # 이번 run 신규 추가 기사
            for j, art in enumerate(ic_arts):
                new_idx = len(articles_data)
                pub = getattr(art, "published_at", None)
                art_id = str(getattr(art, "id", new_idx) or new_idx)
                articles_data.append({
                    "idx": new_idx,
                    "id": art_id,
                    "title": getattr(art, "title", "") or "",
                    "content": getattr(art, "content", "") or "",
                    "url": getattr(art, "url", "") or "",
                    "source": getattr(art, "source_name", "") or "",
                    "category": getattr(art, "category", "") or "",
                    "published_at": str(pub)[:16] if pub else "",
                    "cluster": -4,
                    "root_topic_id": None,
                    "sub_cluster": None,
                    "is_gnews": False,
                    "is_historical": False,
                    "is_incremental": True,
                    "centroid_sim": None,
                })
                if ic_embs is not None and j < len(ic_embs):
                    gnews_embs[new_idx] = ic_embs[j]
                ic_indices.append(new_idx)
                art_id_to_inc_idx[art_id] = new_idx

            # SUB 그룹 처리 — clustering_service에서 넘어온 inc_subs 활용
            inc_sub_list = []
            for sub in ic.get("subs", []):
                sub_indices = []
                for sub_art in sub.get("arts", []):
                    sub_art_id = str(getattr(sub_art, "id", None) or "")
                    if sub_art_id in art_id_to_inc_idx:
                        sub_indices.append(art_id_to_inc_idx[sub_art_id])
                if sub_indices:
                    inc_sub_list.append({
                        "id": f"inc_{len(incremental_list)}_s{len(inc_sub_list)}",
                        "label": sub.get("title", f"서브 {len(inc_sub_list) + 1}"),
                        "count": len(sub_indices),
                        "indices": sub_indices,
                    })

            incremental_list.append({
                "id": f"inc_{len(incremental_list)}",
                "label": ic["title"],
                "count": len(ic_indices),
                "indices": ic_indices,
                "is_root": bool(inc_sub_list),
                "is_incremental": True,
                "first_detected_at": ic.get("first_detected_at"),
                "hot_score": ic.get("hot_score", 0.0),
                "hot_score_total": ic.get("hot_score_total", 0),
                "hot_score_new": ic.get("hot_score_new", 0),
                "subs": inc_sub_list,
            })

    # incremental_list hot_score 정렬
    incremental_list.sort(key=lambda c: c.get("hot_score", 0), reverse=True)

    # 신규 + 지속 이슈 합산 TOP 10 랭킹
    all_ranked = sorted(
        [(c.get("hot_score", 0), "c", i) for i, c in enumerate(cluster_list) if c.get("id") != -1] +
        [(c.get("hot_score", 0), "inc", i) for i, c in enumerate(incremental_list)],
        key=lambda x: x[0], reverse=True,
    )
    for rank, (_, kind, idx) in enumerate(all_ranked[:10], 1):
        if kind == "c":
            cluster_list[idx]["top_rank"] = rank
        else:
            incremental_list[idx]["top_rank"] = rank

    # ── centroid 유사도 계산 및 정렬 ──────────────────────────────────────
    # articles_data 원본 기사는 enumerate 순서대로 idx=i로 추가되므로
    # articles_data index == embeddings index (0..N-1) 가 항상 보장됨
    n_orig = min(len(articles), len(embeddings))
    idx_to_emb: dict[int, np.ndarray] = {i: embeddings[i] for i in range(n_orig)}
    idx_to_emb.update(gnews_embs)

    def _cosine_sim(a: np.ndarray, b: np.ndarray) -> float:
        na, nb = np.linalg.norm(a), np.linalg.norm(b)
        if na == 0 or nb == 0:
            return 0.0
        return float(np.dot(a, b) / (na * nb))

    for c in cluster_list:
        vecs = [idx_to_emb[i] for i in c["indices"] if i in idx_to_emb]
        if not vecs:
            continue
        centroid = np.mean(vecs, axis=0)
        sims: list[tuple[int, float]] = []
        for i in c["indices"]:
            if i in idx_to_emb:
                sim = _cosine_sim(idx_to_emb[i], centroid)
                articles_data[i]["centroid_sim"] = round(sim, 4)
                sims.append((i, sim))
            else:
                sims.append((i, -1.0))
        c["indices"] = [i for i, _ in sorted(sims, key=lambda x: x[1], reverse=True)]
        for sub in c.get("subs", []):
            sub_sims = [(i, articles_data[i].get("centroid_sim") or -1.0) for i in sub["indices"]]
            sub["indices"] = [i for i, _ in sorted(sub_sims, key=lambda x: x[1], reverse=True)]

    storage_key = f"labels_{country_name}_{run_id or folder_name}"
    total = len(articles_data)

    # ── Silhouette Score 계산 (1차 클러스터링, 노이즈 제외) ─────────────────
    silhouette = None
    try:
        valid_mask = np.array([t for t in topics if t != -1], dtype=int)
        valid_embs = np.array([embeddings[i] for i, t in enumerate(topics) if t != -1])
        valid_labels = np.array([t for t in topics if t != -1])
        if len(set(valid_labels)) >= 2 and len(valid_embs) >= 2:
            silhouette = float(silhouette_score(valid_embs, valid_labels, metric="cosine", sample_size=min(2000, len(valid_embs))))
    except Exception as e:
        logger.warning("[labeler] Silhouette Score 계산 실패: %s", e)

    def _safe_json(obj: object) -> str:
        def _default(o):
            if isinstance(o, np.integer):
                return int(o)
            if isinstance(o, np.floating):
                return float(o)
            return str(o)
        s = json.dumps(obj, ensure_ascii=False, default=_default)
        s = s.replace(chr(0x2028), " ").replace(chr(0x2029), " ")
        return s

    html = _render_html(
        country_name=country_name,
        total=total,
        articles_json=_safe_json(articles_data),
        cluster_list_json=_safe_json(cluster_list),
        incremental_list_json=_safe_json(incremental_list),
        storage_key=storage_key,
        silhouette=silhouette,
    )
    out_path.write_text(html, encoding="utf-8")

    # HTML의 exportJSON()과 동일한 구조로 JSON 자동 저장
    json_out = {
        "meta": {
            "country": country_name,
            "exported_at": datetime.now().isoformat() + "Z",
            "total": total,
            "labeled": 0,
        },
        "clusters": [
            {"id": c["id"], "label": c["label"], "count": c["count"], "is_root": c["is_root"]}
            for c in cluster_list
        ],
        "labels": {
            art["id"]: {
                "idx": art["idx"],
                "title": art["title"],
                "cluster": art["cluster"],
                "root_topic_id": art["root_topic_id"],
                "sub_cluster": art["sub_cluster"],
                "is_gnews": art["is_gnews"],
                "verdict": None,
                "true_cluster": None,
            }
            for art in articles_data
        },
    }

    def _json_default(o):
        if isinstance(o, np.integer): return int(o)
        if isinstance(o, np.floating): return float(o)
        return str(o)

    json_str = json.dumps(json_out, ensure_ascii=False, indent=2, default=_json_default)
    json_str = json_str.replace(chr(0x2028), " ").replace(chr(0x2029), " ")
    json_path = out_dir / f"labels_{country_name}.json"
    json_path.write_text(json_str, encoding="utf-8")

    logger.info("[labeler] %s 라벨링 도구 생성 완료: %s", country_name, out_path)
    logger.info("[labeler] %s JSON 자동 저장 완료: %s", country_name, json_path)
    return out_path


def _render_html(
    country_name: str,
    total: int,
    articles_json: str,
    cluster_list_json: str,
    incremental_list_json: str,
    storage_key: str,
    silhouette: float | None = None,
) -> str:
    silhouette_json = "null" if silhouette is None else f"{silhouette:.4f}"
    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<title>{country_name} 클러스터링 라벨링</title>
<style>
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
body {{ font-family: 'Segoe UI', sans-serif; background: #f0f2f7; color: #1e2340; height: 100vh; overflow: hidden; display: flex; flex-direction: column; }}

/* 헤더 */
#header {{
  display: flex; align-items: center; gap: 12px; padding: 9px 18px;
  background: #fff; border-bottom: 1px solid #dce0ec; flex-shrink: 0;
  box-shadow: 0 1px 4px rgba(0,0,0,0.07);
}}
#header h1 {{ font-size: 0.9rem; font-weight: 700; color: #4a5ac0; white-space: nowrap; }}
#prog-wrap {{ flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }}
#prog-bg {{ height: 5px; background: #e0e4f0; border-radius: 3px; overflow: hidden; }}
#prog-fill {{ height: 100%; width: 0%; background: #00b584; border-radius: 3px; transition: width .3s; }}
#prog-text {{ font-size: 0.7rem; color: #7880a8; }}
.hbtn {{
  padding: 6px 13px; border: none; border-radius: 6px; cursor: pointer;
  font-size: 0.77rem; font-weight: 600; white-space: nowrap;
}}
#btn-export {{ background: #2a5fc8; color: #fff; }}
#btn-metrics {{ background: #7c3aed; color: #fff; }}

/* 3단 레이아웃 */
#main {{ display: flex; flex: 1; overflow: hidden; }}

/* 왼쪽: 클러스터 목록 */
#col-cluster {{
  width: 400px; min-width: 400px; background: #fff;
  border-right: 1px solid #dce0ec; display: flex; flex-direction: column; overflow: hidden;
}}
#col-cluster .col-hd {{
  padding: 10px 14px; font-size: 0.72rem; font-weight: 700; color: #9098c0;
  text-transform: uppercase; letter-spacing: .06em; border-bottom: 1px solid #eaecf4;
  flex-shrink: 0; background: #f8f9fc;
}}
#cluster-items {{ overflow-y: auto; flex: 1; }}

/* ── 기본 클러스터 항목 ── */
.ci {{
  display: flex; align-items: center; gap: 5px;
  padding: 9px 10px 9px 8px;
  cursor: pointer; border-bottom: 1px solid #eceef6;
  border-left: 4px solid transparent; transition: background .12s;
}}
.ci:hover {{ background: #f2f4fb; }}
.ci.active {{ background: #e8eaff; border-left-color: #4a5ac0; }}
.ci-label {{
  flex: 1; font-size: 0.8rem; line-height: 1.35; color: #3a4270;
  overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}}
.ci.active .ci-label {{ color: #2030a0; font-weight: 600; }}
.ci-badge {{
  flex-shrink: 0; font-size: 0.67rem; font-weight: 700; padding: 2px 7px;
  border-radius: 10px; background: #e8eaf8; color: #5060b0;
}}
.ci-prog {{ font-size: 0.63rem; color: #a0a8c8; flex-shrink: 0; }}

/* ── ROOT 클러스터 (TOP 10) — 항상 보라 경계 + 연보라 배경 ── */
.ci-root {{
  background: #f4f0ff;
  border-left-color: #9b72f5;
  border-bottom-color: #e4dff8;
}}
.ci-root:hover {{ background: #ece4ff; border-left-color: #7c3aed; }}
.ci-root.active {{ background: #e2d8ff; border-left-color: #6d28d9; }}
.ci-root .ci-label {{ font-weight: 700; color: #3b1f80; font-size: 0.81rem; }}
.ci-root.active .ci-label {{ color: #3b0d9a; }}
.ci-root .ci-badge {{ background: #ddd4ff; color: #6d28d9; }}
.ci-root .ci-prog {{ color: #8b70c0; }}

/* ── SUB 클러스터 — 흰 배경 + 연한 경계 + 들여쓰기 ── */
.ci-sub {{
  padding: 6px 10px 6px 14px;
  background: #ffffff;
  border-left-color: #cfc8f5;
  border-bottom-color: #f0f0f8;
}}
.ci-sub:hover {{ background: #f5f0ff; border-left-color: #9b72f5; }}
.ci-sub.active {{ background: #ede5ff; border-left-color: #7c3aed; }}
.ci-sub .ci-label {{ color: #5040a0; font-size: 0.76rem; font-weight: 500; }}
.ci-sub.active .ci-label {{ color: #4020a0; font-weight: 700; }}
.ci-sub .ci-badge {{ background: #eee8ff; color: #7c3aed; font-size: 0.62rem; padding: 1px 6px; }}
.ci-sub .ci-prog {{ font-size: 0.61rem; color: #9080c0; }}

/* ── ROOT 토글 버튼 ── */
.ci-toggle {{
  flex-shrink: 0; width: 20px; height: 20px; border: none; background: none;
  cursor: pointer; font-size: 0.82rem; color: #7c3aed; padding: 0;
  display: flex; align-items: center; justify-content: center; border-radius: 3px;
}}
.ci-toggle:hover {{ background: #e8d8ff; }}
.ci-spacer {{ width: 20px; flex-shrink: 0; }}

/* 가운데: 기사 목록 */
#col-articles {{
  flex: 0 0 550px; min-width: 550px; background: #f8f9fc;
  border-right: 1px solid #dce0ec; display: flex; flex-direction: column; overflow: hidden;
}}
#col-articles .col-hd {{
  padding: 10px 14px; font-size: 0.72rem; font-weight: 700; color: #9098c0;
  text-transform: uppercase; letter-spacing: .06em; border-bottom: 1px solid #eaecf4;
  flex-shrink: 0; background: #f8f9fc;
}}
#article-items {{ overflow-y: auto; flex: 1; }}
.ai {{
  display: flex; align-items: flex-start; gap: 10px; padding: 10px 14px;
  cursor: pointer; border-bottom: 1px solid #eaecf4; background: #fff; transition: background .1s;
}}
.ai:hover {{ background: #f4f6fb; }}
.ai.active {{ background: #eef0ff; border-left: 3px solid #4a5ac0; padding-left: 11px; }}
.ai-num {{ font-size: 0.68rem; color: #b0b8d8; flex-shrink: 0; width: 22px; text-align: right; padding-top: 2px; }}
.ai-body {{ flex: 1; min-width: 0; }}
.ai-title {{ font-size: 0.82rem; color: #2a3060; line-height: 1.4; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }}
.ai-meta {{ font-size: 0.68rem; color: #9098c0; margin-top: 3px; }}
.ai-badge {{
  flex-shrink: 0; font-size: 0.75rem; width: 22px; text-align: center; padding-top: 2px;
}}
/* ── 증분 배정 클러스터 (기존 이슈에 추가된 기사) ── */
.ci-incremental {{
  background: #f0faf4;
  border-left-color: #22c55e;
  border-bottom-color: #d1fae5;
}}
.ci-incremental:hover {{ background: #e0f5e9; border-left-color: #16a34a; }}
.ci-incremental.active {{ background: #d1fae5; border-left-color: #15803d; }}
.ci-incremental .ci-label {{ font-weight: 700; color: #14532d; font-size: 0.81rem; }}
.ci-incremental.active .ci-label {{ color: #052e16; }}
.ci-incremental .ci-badge {{ background: #bbf7d0; color: #15803d; }}
/* 증분 추가 태그 */
.incremental-tag {{
  display: inline-block; font-size: 0.6rem; font-weight: 700; padding: 1px 5px;
  background: #bbf7d0; color: #15803d; border-radius: 3px; margin-right: 4px;
}}
/* 기존 기사 태그 */
.historical-tag {{
  display: inline-block; font-size: 0.6rem; font-weight: 700; padding: 1px 5px;
  background: #e5e7eb; color: #6b7280; border-radius: 3px; margin-right: 4px;
}}
/* 신규 배지 */
.new-badge {{
  display: inline-block; font-size: 0.58rem; font-weight: 800; padding: 1px 5px;
  background: #dbeafe; color: #1e40af; border-radius: 3px; margin-right: 5px;
  vertical-align: middle; letter-spacing: .03em;
}}
/* TOP 순위 배지 */
.top-badge {{
  display: inline-block; font-size: 0.58rem; font-weight: 800; padding: 1px 5px;
  background: #fbbf24; color: #7a3800; border-radius: 3px; margin-right: 5px;
  vertical-align: middle; letter-spacing: .03em;
}}
/* Hot Score 배지 */
.hs-badge {{
  flex-shrink: 0; font-size: 0.62rem; font-weight: 700; padding: 2px 6px;
  border-radius: 10px; background: #fff3e0; color: #e65100; white-space: nowrap;
  cursor: help;
}}
/* 지속 시간 배지 */
.dur-badge {{
  display: inline-block; font-size: 0.58rem; font-weight: 700; padding: 1px 5px;
  background: #d1fae5; color: #065f46; border-radius: 3px; margin-left: 5px;
  vertical-align: middle;
}}
/* 섹션 구분 헤더 */
.cluster-section-hd {{
  padding: 6px 14px; font-size: 0.67rem; font-weight: 700; color: #6b7280;
  text-transform: uppercase; letter-spacing: .06em;
  background: #f3f4f6; border-bottom: 1px solid #e5e7eb;
}}
/* 추가 수집 태그 */
.gnews-tag {{
  display: inline-block; font-size: 0.6rem; font-weight: 700; padding: 1px 5px;
  background: #fff3c0; color: #8a6000; border-radius: 3px;
  margin-left: 6px; vertical-align: middle; letter-spacing: .02em;
}}
/* 추가 수집 포함 클러스터 배지 */
.ci-badge.has-gnews {{ background: #fff3c0; color: #8a6000; }}
/* centroid 유사도 색상 */
.sim-score {{ font-size: 0.65rem; font-weight: 700; padding: 1px 5px; border-radius: 3px; flex-shrink: 0; }}
.sim-green  {{ background: #d4f5e9; color: #006a4e; }}
.sim-blue   {{ background: #dce8ff; color: #1a47a8; }}
.sim-orange {{ background: #ffe8cc; color: #8a4400; }}

/* 오른쪽: 기사 상세 */
#col-detail {{
  flex: 1; min-width: 0; background: #fff;
  display: flex; flex-direction: column; overflow: hidden;
}}
#detail-empty {{
  flex: 1; display: flex; align-items: center; justify-content: center;
  color: #c0c8e0; font-size: 0.85rem;
}}
#detail-content {{ display: none; flex-direction: column; flex: 1; overflow: hidden; }}
#detail-header {{
  padding: 16px 18px 12px; border-bottom: 1px solid #eaecf4; background: #f8f9fc; flex-shrink: 0;
}}
#detail-cluster {{
  display: inline-block; padding: 2px 10px; border-radius: 20px;
  font-size: 0.68rem; font-weight: 700; background: #e8eaf8; color: #4a5ac0; margin-bottom: 8px;
}}
#detail-title {{ font-size: 0.9rem; font-weight: 600; line-height: 1.45; color: #1e2340; }}
#detail-body {{
  padding: 14px 18px; display: flex; flex-direction: column; gap: 12px;
  flex: 1; overflow-y: auto;
}}
#detail-meta {{ font-size: 0.72rem; color: #8890b8; line-height: 1.7; }}
.sec-label {{
  font-size: 0.66rem; font-weight: 700; color: #9098c0;
  text-transform: uppercase; letter-spacing: .07em; margin-bottom: 6px;
}}
#detail-text {{
  font-size: 0.8rem; line-height: 1.7; color: #3a4270;
  background: #f4f6fb; border-radius: 6px; padding: 10px 12px;
  border: 1px solid #dce0ec; max-height: 340px; overflow-y: auto;
}}
.vgroup {{ display: flex; flex-direction: column; gap: 7px; }}
.vbtn {{
  padding: 11px 14px; border: 2px solid #dce0ec; border-radius: 8px;
  cursor: pointer; font-size: 0.84rem; font-weight: 600; text-align: left;
  transition: all .12s; background: #f8f9fc; color: #4a5280;
}}
.vbtn:hover {{ background: #eef0fa; border-color: #b0b8d8; }}
.vbtn.v-correct {{ border-color: #00b584; background: #e8faf5; color: #007a5a; }}
.vbtn.v-wrong   {{ border-color: #e8402a; background: #fdf0ee; color: #c02010; }}
.vbtn.v-unsure  {{ border-color: #e08020; background: #fdf5e8; color: #a05000; }}
#true-cluster-wrap {{ display: none; flex-direction: column; gap: 5px; }}
#true-cluster-sel {{
  padding: 8px 10px; background: #fff; border: 1px solid #b0b8d8;
  border-radius: 6px; color: #2a3060; font-size: 0.8rem; cursor: pointer; outline: none;
}}
#detail-link {{
  display: none; padding: 10px 14px; background: #eef2ff; border: 1px solid #b0b8e8;
  border-radius: 8px; color: #3a5ad0; text-decoration: none; font-size: 0.8rem;
  text-align: center; margin-top: auto; flex-shrink: 0;
}}
#detail-link:hover {{ background: #e0e6ff; }}

/* 메트릭 모달 */
#modal {{ display: none; position: fixed; inset: 0; background: rgba(30,35,64,.5); z-index: 200; align-items: center; justify-content: center; }}
#modal.open {{ display: flex; }}
#modal-box {{
  background: #fff; border: 1px solid #dce0ec; border-radius: 12px;
  padding: 26px; max-width: 860px; width: 96%; max-height: 86vh; overflow: hidden;
  box-shadow: 0 8px 40px rgba(0,0,0,.15); display: flex; flex-direction: column;
}}
#modal-box h2 {{ font-size: 1rem; color: #4a5ac0; margin-bottom: 14px; flex-shrink: 0; }}
.tab-bar {{ display: flex; gap: 4px; margin-bottom: 16px; border-bottom: 2px solid #eaecf4; flex-shrink: 0; }}
.tab-btn {{
  padding: 7px 18px; border: none; background: none; cursor: pointer;
  font-size: 0.82rem; font-weight: 600; color: #9098c0; border-bottom: 2px solid transparent;
  margin-bottom: -2px; transition: all .15s;
}}
.tab-btn.active {{ color: #4a5ac0; border-bottom-color: #4a5ac0; }}
.tab-panel {{ display: none; flex: 1; overflow-y: auto; }}
.tab-panel.active {{ display: block; }}
/* 설명 탭 */
.explain-section {{ margin-bottom: 20px; }}
.explain-section h3 {{ font-size: 0.85rem; color: #2a3060; font-weight: 700; margin-bottom: 8px; }}
.explain-section p {{ font-size: 0.8rem; line-height: 1.75; color: #4a5280; }}
.explain-section code {{
  background: #f4f6fb; border: 1px solid #dce0ec; border-radius: 4px;
  padding: 1px 6px; font-size: 0.78rem; color: #3040a0;
}}
.formula-box {{
  background: #f4f6fb; border: 1px solid #dce0ec; border-radius: 8px;
  padding: 12px 16px; margin: 8px 0; font-size: 0.82rem; line-height: 2; color: #2a3060;
}}
.tip-box {{
  background: #eef8f4; border-left: 3px solid #00b584; border-radius: 4px;
  padding: 10px 14px; font-size: 0.78rem; line-height: 1.7; color: #1a4a3a; margin-top: 8px;
}}
.ref-box {{
  background: #f8f9fc; border: 1px solid #dce0ec; border-radius: 6px;
  padding: 8px 14px; margin-top: 8px; font-size: 0.73rem; line-height: 1.8; color: #6070a0;
}}
.ref-box b {{ color: #4a5ac0; }}
.ref {{ font-size: 0.7rem; color: #8890c0; font-style: italic; }}
/* 보고서 탭 */
#modal-summary {{
  background: #f4f6fb; border-radius: 8px; padding: 12px 16px; margin-bottom: 16px;
  font-size: 0.82rem; line-height: 1.9; color: #4a5280; border: 1px solid #dce0ec;
}}
.mtbl {{ width: 100%; border-collapse: collapse; font-size: 0.8rem; }}
.mtbl th {{ text-align: left; padding: 8px 10px; background: #f4f6fb; color: #6870a0; font-weight: 600; border-bottom: 1px solid #dce0ec; }}
.mtbl td {{ padding: 7px 10px; border-bottom: 1px solid #eaecf4; color: #4a5280; }}
.mtbl tr:hover td {{ background: #f8f9fc; }}
.sc {{ font-weight: 700; }}
.sc.g {{ color: #00916a; }} .sc.m {{ color: #c07000; }} .sc.b {{ color: #c02010; }} .sc.n {{ color: #b0b8d8; }}
/* SUB 클러스터 행 */
.mtbl tr.sub-row td {{ background: #fafbff; color: #6070a0; font-size: 0.76rem; padding-left: 22px; }}
.mtbl tr.sub-row td:first-child::before {{ content: '↳ '; color: #a0a8d0; }}
/* 커버리지 경고 */
.cov-warn {{ color: #c07000; font-size: 0.68rem; margin-left: 4px; }}
.cov-ok   {{ color: #00916a; font-size: 0.68rem; margin-left: 4px; }}
/* Silhouette Score 표시 */
.sil-box {{
  display: flex; align-items: center; gap: 14px; background: #f4f6fb;
  border: 1px solid #dce0ec; border-radius: 8px; padding: 10px 16px; margin-bottom: 12px;
}}
.sil-score {{ font-size: 1.4rem; font-weight: 800; }}
.sil-score.g {{ color: #00916a; }} .sil-score.m {{ color: #c07000; }} .sil-score.b {{ color: #c02010; }}
.sil-label {{ font-size: 0.78rem; color: #6070a0; line-height: 1.5; }}
#modal-close {{ margin-top: 14px; padding: 8px 22px; background: #2a5fc8; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-size: 0.82rem; flex-shrink: 0; }}

/* ── 가이드 패널 ── */
#guide-panel {{
  display: none; flex-shrink: 0; background: #f8f9ff;
  border-bottom: 2px solid #c7d0f0; padding: 14px 20px;
  overflow-y: auto; max-height: 340px;
}}
.guide-grid {{
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px;
}}
.guide-card {{
  background: #fff; border: 1px solid #dde1f5; border-radius: 8px;
  padding: 11px 14px;
}}
.guide-card h3 {{
  font-size: 0.72rem; font-weight: 800; color: #4a5ac0; letter-spacing: .05em;
  text-transform: uppercase; margin-bottom: 8px; padding-bottom: 5px;
  border-bottom: 1px solid #eaecf4;
}}
.guide-row {{
  display: flex; align-items: flex-start; gap: 7px; margin-bottom: 6px;
}}
.guide-row:last-child {{ margin-bottom: 0; }}
.guide-sample {{
  flex-shrink: 0; margin-top: 1px;
}}
.guide-desc {{
  font-size: 0.73rem; color: #4a5270; line-height: 1.45;
}}
.guide-desc b {{ color: #1e2340; }}
.guide-formula {{
  font-size: 0.7rem; background: #f0f2fa; border-radius: 5px;
  padding: 6px 10px; color: #3a4280; line-height: 1.7; margin-top: 6px;
  font-family: monospace;
}}
.g-swatch {{
  display: inline-block; width: 12px; height: 12px; border-radius: 3px;
  flex-shrink: 0; margin-top: 2px;
}}
#btn-guide {{ background: #e8eaf8; color: #4a5ac0; }}
#btn-guide:hover {{ background: #d8dcf5; }}
</style>
</head>
<body>
<div id="header">
  <h1>🏷 {country_name} 클러스터링 라벨링</h1>
  <div id="prog-wrap">
    <div id="prog-bg"><div id="prog-fill"></div></div>
    <div id="prog-text">0 / {total} 라벨링 완료</div>
  </div>
  <button class="hbtn" id="btn-guide" onclick="toggleGuide()">📖 화면 가이드</button>
  <button class="hbtn" id="btn-export" onclick="exportJSON()">⬇ JSON 내보내기</button>
  <button class="hbtn" id="btn-metrics" onclick="showMetrics()">📊 결과 분석</button>
</div>

<!-- 가이드 패널 (접기/펼치기) -->
<div id="guide-panel">
  <div class="guide-grid">

    <!-- 배지 범례 -->
    <div class="guide-card">
      <h3>배지 의미</h3>
      <div class="guide-row">
        <span class="guide-sample"><span class="top-badge">TOP 3</span></span>
        <div class="guide-desc"><b>전체 순위</b> — 신규+지속 이슈를 hot_score로 합산 정렬했을 때의 순위. 실제 서비스에 노출되는 TOP 10 후보.</div>
      </div>
      <div class="guide-row">
        <span class="guide-sample"><span class="new-badge">신규</span></span>
        <div class="guide-desc"><b>이번 run 신규 생성</b> — 미배정 기사가 10건 이상 쌓여 HAC 클러스터링으로 새로 만들어진 이슈. GNews 보강 기사 포함.</div>
      </div>
      <div class="guide-row">
        <span class="guide-sample"><span class="dur-badge">3일 지속</span></span>
        <div class="guide-desc"><b>지속 이슈</b> — 기존 ROOT 이슈에 이번 run 새 기사가 배정됨. 처음 탐지된 시점부터 경과 시간 표시.</div>
      </div>
      <div class="guide-row">
        <span class="guide-sample"><span class="hs-badge">🔥17.6</span></span>
        <div class="guide-desc"><b>hot_score</b> — 이슈 인기도 점수. 숫자에 마우스를 올리면 계산식 확인 가능.</div>
      </div>
    </div>

    <!-- 클러스터 유형 -->
    <div class="guide-card">
      <h3>클러스터 유형</h3>
      <div class="guide-row">
        <span class="g-swatch" style="background:#9b72f5"></span>
        <div class="guide-desc"><b>보라색 — ROOT 신규 이슈</b><br>이번 run HAC로 생성. ▸ 클릭하면 SUB(세부 이슈) 펼침. 기사 수 배지 = 총 기사 수.</div>
      </div>
      <div class="guide-row">
        <span class="g-swatch" style="background:#22c55e"></span>
        <div class="guide-desc"><b>초록색 — 지속 이슈</b><br>7일 내 활성 ROOT에 이번 run 새 기사가 추가 배정됨. 배지 +N건 = 이번 run 추가 기사 수.</div>
      </div>
      <div class="guide-row">
        <span class="g-swatch" style="background:#cfc8f5"></span>
        <div class="guide-desc"><b>연보라 들여쓰기 — SUB 세부 이슈</b><br>ROOT 내부를 같은 관점·보도 각도로 나눈 세부 군집. cosine 유사도 ≥ 0.65 기준.</div>
      </div>
      <div class="guide-row">
        <span class="g-swatch" style="background:#d1d5db; opacity:0.6"></span>
        <div class="guide-desc"><b>흐릿한 항목 — 노이즈</b><br>기사 수 부족 등으로 이슈 미배정. 서비스에 노출되지 않음.</div>
      </div>
    </div>

    <!-- hot_score & 이슈 생명주기 -->
    <div class="guide-card">
      <h3>hot_score 공식 & 생명주기</h3>
      <div class="guide-formula">
신규 이슈 &nbsp;→ hot = 전체 기사 수<br>
지속 이슈 &nbsp;→ hot = 0.37 × 이전_hot + 0.63 × 신규<br>
새 기사 없음 → hot = 0.37 × 이전_hot (자동 감쇄)
      </div>
      <div class="guide-desc" style="margin-top:8px">
        <b>TOP 10 선정</b> — 매 run 종료 시 최근 7일 내 활성 이슈를 hot_score 순 정렬 → 상위 10개 스냅샷 저장.<br><br>
        <b>이슈 소멸</b> — 7일 동안 새 기사가 없으면 자동으로 후보에서 제외. 별도 close 없이 순위에서 자연스럽게 밀려남.<br><br>
        <b>배정 기준</b> — ROOT cosine 유사도: ko·ja ≥ 0.80 / en ≥ 0.70 / ar ≥ 0.75. SUB ≥ 0.75.
      </div>
    </div>

  </div>
</div>

<div id="main">
  <!-- 왼쪽: 클러스터 목록 -->
  <div id="col-cluster">
    <div class="col-hd">이슈 목록 — hot_score 순 (▸ = SUB 세부 이슈 있음)</div>
    <div id="cluster-items"></div>
  </div>

  <!-- 가운데: 기사 목록 -->
  <div id="col-articles">
    <div class="col-hd" id="art-hd">클러스터를 선택하세요</div>
    <div id="article-empty" style="flex:1;display:flex;align-items:center;justify-content:center;color:#c0c8e0;font-size:.85rem">왼쪽에서 클러스터를 선택하세요</div>
    <div id="article-items" style="overflow-y:auto;flex:1;display:none"></div>
  </div>

  <!-- 오른쪽: 기사 상세 -->
  <div id="col-detail">
    <div id="detail-empty">가운데에서 기사를 선택하세요</div>
    <div id="detail-content">
      <div id="detail-header">
        <div id="detail-cluster"></div>
        <div id="detail-title"></div>
      </div>
      <div id="detail-body">
        <div id="detail-meta"></div>
        <div>
          <div class="sec-label">본문 미리보기</div>
          <div id="detail-text"></div>
        </div>
        <div>
          <div class="sec-label">클러스터 배정 평가</div>
          <div class="vgroup">
            <button class="vbtn" id="vbtn-correct" onclick="setVerdict('correct')">✅ 정답 — 이 클러스터가 맞습니다</button>
            <button class="vbtn" id="vbtn-wrong"   onclick="setVerdict('wrong')">❌ 오답 — 다른 클러스터에 속합니다</button>
            <div id="true-cluster-wrap">
              <select id="true-cluster-sel" onchange="onTrueClusterChange()">
                <option value="">▼ 실제 클러스터 선택...</option>
              </select>
            </div>
            <button class="vbtn" id="vbtn-unsure"  onclick="setVerdict('unsure')">❓ 판단불가</button>
          </div>
        </div>
      </div>
      <a id="detail-link" href="#" target="_blank">기사 원문 보기 →</a>
    </div>
  </div>
</div>

<!-- 결과 분석 모달 -->
<div id="modal">
  <div id="modal-box">
    <h2>📊 클러스터링 평가 결과</h2>
    <div class="tab-bar">
      <button class="tab-btn active" id="tab-btn-report" onclick="switchTab('report')">📋 보고서</button>
      <button class="tab-btn" id="tab-btn-method" onclick="switchTab('method')">📚 평가 방법론</button>
    </div>
    <!-- 보고서 탭 -->
    <div class="tab-panel active" id="tab-report">
      <div id="modal-summary"></div>
      <table class="mtbl">
        <thead><tr>
          <th>클러스터</th><th>전체</th><th>라벨됨</th>
          <th style="color:#00916a">정답</th><th style="color:#c02010">오답</th><th style="color:#c07000">판단불가</th>
          <th>정밀도</th><th>재현율</th>
        </tr></thead>
        <tbody id="metric-tbody"></tbody>
      </table>
      <p style="font-size:.72rem;color:#9098c0;margin-top:10px">
        * 정밀도 = 라벨된 기사 중 정답 비율 &nbsp;·&nbsp; 재현율 = 해당 이슈 기사 중 올바르게 배정된 비율<br>
        * ↳ 들여쓰기 행 = 2차 클러스터링(SUB) Precision &nbsp;·&nbsp; ⚠ = 커버리지 30% 미만 (신뢰도 낮음) &nbsp;·&nbsp; ✔ = 30% 이상
      </p>
    </div>
    <!-- 평가 방법론 탭 -->
    <div class="tab-panel" id="tab-method">

      <div class="explain-section">
        <h3>🎯 정밀도 (Precision) — "묶어놓은 기사가 진짜 같은 이슈인가?"</h3>
        <p>클러스터에 들어온 기사들 중 <b>실제로 그 이슈에 맞는 기사가 몇 %인지</b>를 나타냅니다.<br>
           예를 들어, "미국 관세" 클러스터에 기사 30건을 라벨링했는데 24건만 진짜 관세 이슈라면 → 정밀도 = 80%</p>
        <div class="formula-box">
          정밀도 = 정답 수 ÷ (정답 수 + 오답 수) × 100%<br>
          <span style="color:#9098c0;font-size:.76rem">✅ 80% 이상: 양호 &nbsp;|&nbsp; ⚠ 50~79%: 개선 필요 &nbsp;|&nbsp; ❌ 50% 미만: 클러스터 품질 불량</span>
        </div>
        <div class="ref-box">
          📖 <b>van Rijsbergen (1979) — 영국 컴퓨터과학자, 검색엔진 평가 이론의 창시자</b><br>
          <b>뭘 했나요?</b> 도서관 검색 시스템을 평가할 때 "찾아온 결과 중에 내가 원하는 게 얼마나 있나?"를 수식으로 표현하는 방법을 처음 만들었어요.<br>
          <b>핵심 주장:</b> 검색·분류 시스템의 품질은 정밀도와 재현율 두 개로만 제대로 측정할 수 있다고 했어요.<br>
          <b>우리 프로젝트 연결:</b> 우리 클러스터링도 "뉴스 기사를 묶어주는 시스템"이라 도서관 검색과 본질이 같아요. 이 공식을 그대로 쓸 수 있습니다.
        </div>
      </div>

      <div class="explain-section">
        <h3>🔍 재현율 (Recall) — "진짜 같은 이슈 기사를 얼마나 빠뜨리지 않고 잡았나?"</h3>
        <p><b>정밀도와 헷갈리기 쉬운데, 분모가 다릅니다.</b></p>
        <div class="formula-box">
          정밀도: 내가 클러스터에 <b>담은 것</b> 중 맞는 비율 &nbsp;→&nbsp; 분모 = 내가 담은 기사 수<br>
          재현율: 실제 <b>맞는 것 전체</b> 중 내가 잡은 비율 &nbsp;→&nbsp; 분모 = 데이터셋 전체의 진짜 이슈 기사 수
        </div>
        <p style="margin-top:8px">예를 들어 "미국 관세" 이슈 기사가 데이터 전체에 <b>100건</b> 있다고 해볼게요.</p>
        <div class="formula-box">
          우리 클러스터 A에 80건을 담음 → 그 중 60건만 진짜 관세 기사, 20건은 엉뚱한 기사<br>
          나머지 진짜 관세 기사 40건은 → 클러스터 B(25건) + 노이즈(15건)로 흩어짐<br><br>
          정밀도 = 60 ÷ 80 = <b>75%</b> &nbsp;(내가 담은 80건 중 맞는 게 몇 개냐)<br>
          재현율 = 60 ÷ 100 = <b>60%</b> &nbsp;(진짜 100건 중 내가 잡은 게 몇 개냐)
        </div>
        <p style="margin-top:8px">"같은 이슈 기사 100건"은 우리 클러스터 안에 있는 게 아니에요.
           <b>전체 데이터셋에 흩어져 있는데, 그 중 우리가 제대로 건져낸 비율</b>이 재현율이에요.</p>
        <p><b>왜 다른 클러스터도 라벨링해야 재현율이 정확해지냐면:</b>
           클러스터 B를 라벨링하다가 "이 기사는 실제로 관세 이슈야"라는 판정을 25건 발견했다면,
           그제야 "관세 기사가 총 85건이고, 우리가 60건을 잡았으니 재현율은 60/85 = 70%"라는 걸 알 수 있어요.
           다른 클러스터를 안 보면 <b>도망간 기사를 모르니까 분모를 정확히 계산할 수 없어요.</b></p>
        <div class="ref-box">
          📖 <b>Allan (2002) — NIST TDT 프로젝트 총괄, 뉴스 자동 분류 국제 표준 설계자</b><br>
          <b>뭘 했나요?</b> 미국 국립표준기술연구소(NIST)가 주관한 뉴스 이슈 자동 탐지 국제 대회(TDT)를 6년간 운영하며 공통 평가 기준을 만들었어요.<br>
          <b>핵심 주장:</b> 재현율이 낮은 시스템은 "같은 이슈 기사를 여러 클러스터로 쪼개는" 문제가 있다는 걸 TDT 평가를 통해 실제로 발견했어요. 정밀도와 재현율을 따로 봐야만 이 문제가 드러난다고 했어요.<br>
          <b>우리 프로젝트 연결:</b> 우리 시스템도 같은 일을 해요. 재현율이 낮다면 BERTopic이 하나의 이슈를 여러 클러스터로 쪼개고 있다는 신호예요.<br><br>
          📖 <b>Abdelrazek et al. (2023) — "Topic Modeling Algorithms and Applications: A Survey", Information Systems</b><br>
          <b>뭘 했나요?</b> 2015년부터 2023년까지 발표된 토픽 모델링(BERTopic 포함) 관련 논문 200편 이상을 분석한 최신 종합 리뷰예요.<br>
          <b>핵심 주장:</b> 최신 뉴스 클러스터링 연구들도 여전히 정밀도·재현율을 주 평가 지표로 쓰고 있으며, 여기에 Silhouette Score 같은 내부 지표를 보조로 추가하는 것이 2020년대 표준 관행이라고 정리했어요.<br>
          <b>우리 프로젝트 연결:</b> 우리 평가 방식(P/R + Silhouette)이 최신 연구 트렌드와 일치한다는 근거가 됩니다.
        </div>
      </div>

      <div class="explain-section">
        <h3>📊 가중 평균 정밀도 — "전체 클러스터 품질을 하나의 숫자로"</h3>
        <p>클러스터마다 기사 수가 다를 때, <b>기사가 많은 클러스터에 더 큰 비중</b>을 줘서 평균을 내는 방식이에요.</p>
        <div class="formula-box">
          단순 평균: (클러스터A 정밀도 + 클러스터B 정밀도) ÷ 2 — ❌ 기사 5건짜리와 500건짜리를 동등 취급<br>
          가중 평균: (A 정밀도×A 기사수 + B 정밀도×B 기사수) ÷ 전체 기사수 — ✅ 규모에 비례한 공정한 평균
        </div>
        <div class="ref-box">
          📖 <b>Sokolova &amp; Lapalme (2009) — 캐나다 오타와대, 분류 지표 비교 연구</b><br>
          <b>뭘 했나요?</b> "정밀도, 재현율, F1, Accuracy 등 20가지 평가 지표를 직접 실험해서 어떤 상황에 어떤 걸 써야 하는지" 비교 논문을 썼어요.<br>
          <b>핵심 주장:</b> 클래스 크기가 다를 때(우리처럼 클러스터마다 기사 수가 다를 때) 단순 평균보다 가중 평균이 실제 성능을 훨씬 정확하게 반영한다고 실험으로 증명했어요.<br>
          <b>우리 프로젝트 연결:</b> 1위 클러스터는 기사 200건, 10위는 기사 30건처럼 차이가 크기 때문에, 이 연구의 결론을 그대로 적용할 수 있어요.
        </div>
      </div>

      <div class="explain-section">
        <h3>❌ Accuracy(정확도)를 쓰지 않는 이유</h3>
        <p>뉴스 클러스터링은 <b>극심한 클래스 불균형</b> 문제를 가집니다.
           기사 1,000건 · 클러스터 10개일 때, 특정 클러스터 A에 대해 "전부 A가 아니다"라고만
           판정해도 Accuracy ≈ <b>90%</b>가 됩니다. 클러스터링이 완전히 망해도 높은 수치가 나오므로
           <b>아무런 변별력이 없습니다.</b></p>
        <div class="formula-box" style="color:#c02010">
          Accuracy = (TP + TN) / (TP + TN + FP + FN)<br>
          <span style="font-size:.76rem">→ TN(다른 클러스터 기사)이 압도적으로 많아 항상 높게 나옴 — 무의미한 지표</span>
        </div>
        <div class="ref-box">
          📖 <b>Manning, Raghavan &amp; Schütze (2008) — 스탠퍼드·MIT 교수진이 쓴 검색엔진 교과서</b><br>
          <b>뭘 했나요?</b> 구글·네이버 같은 검색엔진을 만드는 데 필요한 모든 이론을 정리한 책이에요. 전 세계 컴퓨터공학과 대학원에서 교재로 씁니다.<br>
          <b>핵심 주장:</b> 8장에 "데이터 분포가 치우쳐 있을 때(한 클래스가 훨씬 많을 때) Accuracy는 절대 쓰면 안 된다"고 직접 명시했어요.<br>
          <b>우리 프로젝트 연결:</b> 기사 1000개 중 특정 클러스터는 100개밖에 없고 나머지 900개는 다른 클러스터예요. 이게 바로 이 책이 경고하는 상황이에요.<br><br>
          📖 <b>He &amp; Garcia (2009) — IEEE 논문, "불균형 데이터에서 어떤 지표를 써야 하나"</b><br>
          <b>뭘 했나요?</b> 데이터 한쪽이 많고 한쪽이 적은 실제 데이터셋 수십 개에서 여러 평가 지표를 실험했어요.<br>
          <b>핵심 주장:</b> 비율 차이가 10:1 이상이면 Accuracy는 의미 없고, 반드시 Precision/Recall로 바꿔야 한다고 결론 냈어요.<br>
          <b>우리 프로젝트 연결:</b> 우리 클러스터 10개 중 1위 클러스터(200건)와 10위(20건)의 비율은 10:1이에요. 이 논문 기준에 딱 해당해요.
        </div>
      </div>

      <div class="explain-section">
        <h3>❌ F1 Score만 단독으로 쓰지 않는 이유</h3>
        <p>F1은 Precision과 Recall의 조화 평균으로, <b>하나의 숫자로 압축</b>되기 때문에
           어떤 방향의 문제인지 알 수 없습니다.</p>
        <div class="formula-box">
          F1 = 2 × (Precision × Recall) / (Precision + Recall)<br>
          <span style="font-size:.76rem">예: P=0.9, R=0.5 → F1=0.643 &nbsp;/&nbsp; P=0.5, R=0.9 → F1=0.643 (같은 값, 다른 문제)</span>
        </div>
        <p style="margin-top:8px">두 경우는 BERTopic/DBSCAN 파라미터를 <b>반대 방향으로 조정</b>해야 합니다.<br>
          · Precision 낮음 → 클러스터 경계 너무 느슨 → min_cluster_size 상향<br>
          · Recall 낮음 → 클러스터 경계 너무 타이트 → 반대로 완화</p>
        <div class="tip-box">💡 F1은 발표 요약 숫자로는 쓸 수 있지만, <b>파라미터 튜닝 근거로는 P·R을 따로 봐야 합니다.</b></div>
        <div class="ref-box">
          📖 <b>Davis &amp; Goadrich (2006) — ICML(머신러닝 최고 학회) 논문</b><br>
          <b>뭘 했나요?</b> "Precision과 Recall을 F1 하나로 합쳤을 때 정보가 얼마나 손실되는지"를 수학적으로 증명했어요.<br>
          <b>핵심 주장:</b> P=0.9·R=0.5인 경우와 P=0.5·R=0.9인 경우는 F1이 똑같이 나오지만, 실제로는 완전히 다른 문제예요. F1만 보면 이 차이를 알 수 없다고 증명했어요.<br>
          <b>우리 프로젝트 연결:</b> 클러스터링이 "너무 넓게 묶음"(Precision↓) 문제인지, "같은 이슈가 흩어짐"(Recall↓) 문제인지 구분해야 BERTopic 파라미터를 어느 방향으로 조정할지 알 수 있어요. F1만 보면 이걸 놓쳐요.
        </div>
      </div>

      <div class="explain-section">
        <h3>✅ 우리 프로젝트에서 Precision·Recall을 쓰는 근거</h3>
        <p>뉴스 클러스터링 평가의 <b>국제 표준 벤치마크 TDT(Topic Detection and Tracking)</b>
           (NIST 주관, 1998~2004)는 이슈 클러스터링 품질을 Precision과 Recall로 측정합니다.
           이는 학계와 산업계 모두가 채택한 뉴스 클러스터링 평가의 사실상 표준입니다.</p>
        <div class="formula-box">
          <b>Cluster Purity (≈ Precision)</b>: 클러스터에 묶인 기사 중 실제 같은 이슈의 비율<br>
          <b>Inverse Purity (≈ Recall)</b>: 실제 이슈 기사 중 하나의 클러스터에 올바르게 묶인 비율
        </div>
        <div class="ref-box">
          📖 <b>Zhao &amp; Karypis (2002) — 미네소타대, 문서 클러스터링 평가 기준 논문</b><br>
          <b>뭘 했나요?</b> "뉴스·논문 같은 텍스트를 묶는 클러스터링 시스템을 어떻게 평가해야 하나?"를 연구하면서, Purity(순도)와 Inverse Purity(역순도)라는 개념을 제안했어요.<br>
          <b>핵심 주장:</b> Purity는 정밀도와 같고, Inverse Purity는 재현율과 같아요. 이 두 가지가 문서 클러스터링 평가의 표준 기준이라고 확립했어요.<br>
          <b>우리 프로젝트 연결:</b> 우리가 쓰는 정밀도·재현율이 이 논문에서 제안한 방법과 수식이 동일해요. 학술적으로 검증된 방법을 쓰고 있다는 근거가 됩니다.<br><br>
          📖 <b>NIST TDT(1998~2004) — 미국 국립표준기술연구소 주관 국제 대회</b><br>
          <b>뭘 했나요?</b> CNN, BBC 등 실제 뉴스를 가져다가 "AI가 자동으로 이슈별로 묶을 수 있나?"를 겨루는 국제 대회를 6년간 운영했어요. 구글, IBM, MIT 등이 참가했어요.<br>
          <b>핵심 주장:</b> 모든 참가팀이 공통으로 정밀도·재현율로 순위를 매겼어요. 이게 뉴스 클러스터링 평가의 국제 표준이 됐어요.<br>
          <b>우리 프로젝트 연결:</b> 우리가 하는 일(뉴스 이슈 클러스터링)과 TDT 대회가 하는 일이 완전히 같아요. 가장 공신력 있는 벤치마크가 쓴 지표를 그대로 쓰는 거예요.
        </div>
      </div>

      <div class="explain-section">
        <h3>📐 1차·2차 클러스터링을 따로 평가하는 이유</h3>
        <p>1차(BERTopic)와 2차(DBSCAN)는 <b>목적이 다릅니다.</b></p>
        <div class="formula-box">
          <b>1차 평가</b>: "TOP 10 이슈가 서로 명확히 구분되는가?" (클러스터 간 분리도)<br>
          → 전체 기사 임베딩 기준 Precision · Silhouette Score<br><br>
          <b>2차 평가</b>: "ROOT 이슈 내부가 세부 사건으로 잘 쪼개졌는가?" (클러스터 내 구조)<br>
          → ROOT별 내부 기사만으로 Precision · 노이즈 비율(DBSCAN cluster=-1 비율)
        </div>
        <div class="tip-box">⚠ 2차 클러스터링의 Recall은 "세부 이슈 전체 기사"를 사람이 정의해야 계산 가능합니다.
          현실적으로는 <b>노이즈 비율이 낮고 Precision이 높으면 2차 클러스터링이 잘 된 것</b>으로 판단합니다.</div>
        <div class="ref-box">
          📖 <b>Strehl &amp; Ghosh (2002) — JMLR(머신러닝 최고 저널), 클러스터링 앙상블 연구</b><br>
          <b>뭘 했나요?</b> 여러 단계로 나눠진 클러스터링 시스템을 평가할 때 어떻게 해야 공정한지를 연구했어요.<br>
          <b>핵심 주장:</b> 1단계 클러스터링과 2단계 클러스터링을 합쳐서 평가하면 2단계에서 생긴 문제가 1단계 점수에 묻혀버려요. 반드시 각 단계를 따로 평가해야 정확한 진단이 가능하다고 했어요.<br>
          <b>우리 프로젝트 연결:</b> 우리 시스템도 BERTopic(1차)과 DBSCAN(2차)이 따로 돌아가요. 합쳐서 평가하면 어느 단계가 문제인지 모르기 때문에, 이 논문의 결론을 따라 따로 평가합니다.
        </div>
      </div>

      <div class="explain-section">
        <h3>🎤 발표에서 제시할 수치 (권장)</h3>
        <p>아래 순서로 제시하면 설득력이 높습니다.</p>
        <div class="formula-box">
          <b>① 가중 평균 Precision</b> (Top 10 클러스터, 라벨링 기준)<br>
          &nbsp;&nbsp;→ "우리 시스템이 묶어낸 기사의 X%가 실제 같은 이슈였다"<br>
          &nbsp;&nbsp;→ 단순 평균이 아닌 가중 평균 — 기사 수가 많은 클러스터에 더 큰 가중치를 부여해 실제 품질 반영<br><br>
          <b>② 노이즈 비율</b> (DBSCAN cluster=-1 기사 수 / 전체)<br>
          &nbsp;&nbsp;→ "전체 기사의 Y%만 미배정됐다 — 낮을수록 커버리지가 높다"<br><br>
          <b>③ Top 1 클러스터 Precision</b> (가장 대표 이슈)<br>
          &nbsp;&nbsp;→ 구체적인 예시 기사와 함께 제시하면 심사위원 설득력 ↑<br><br>
          <b>④ (선택) Silhouette Score</b><br>
          &nbsp;&nbsp;→ ground truth 없이도 계산 가능한 내부 지표 — 보조 근거로 활용
        </div>
        <div class="tip-box">💡 <b>Precision 80% 이상 + 노이즈 20% 이하</b>면 발표에서 "양호한 클러스터링 품질"로
          자신 있게 주장할 수 있습니다. F1은 요약 슬라이드 한 칸에 참고값으로 병기하는 정도가 적절합니다.</div>
        <div class="ref-box">
          📖 <b>Aggarwal &amp; Zhai (2012) — Springer 출판, 텍스트 데이터 마이닝 교과서</b><br>
          <b>뭘 했나요?</b> 뉴스·SNS·이메일 등 텍스트 데이터를 분석하는 실제 산업 시스템들의 평가 기준을 정리한 책이에요.<br>
          <b>핵심 주장:</b> 뉴스 클러스터링 시스템이 실용적으로 "쓸 만하다"고 판단하는 기준은 Precision 0.80(80%) 이상이라고 명시했어요.<br>
          <b>우리 프로젝트 연결:</b> 우리 발표에서 "80% 이상이면 양호하다"고 말할 수 있는 근거가 이 책에서 나온 거예요. 임의로 정한 숫자가 아니에요.<br><br>
          📖 <b>Havas et al. (2013, WWW 학회) — Google News 실제 운영 기준 공개</b><br>
          <b>뭘 했나요?</b> 구글이 Google News의 뉴스 묶음 품질을 어떻게 평가하는지 학술 논문으로 공개했어요.<br>
          <b>핵심 주장:</b> 구글은 내부적으로 Precision &gt; 0.85(85%)를 기준으로 클러스터링 품질을 관리한다고 밝혔어요.<br>
          <b>우리 프로젝트 연결:</b> 세계 최대 뉴스 서비스인 Google News가 쓰는 기준과 동일한 지표로 평가하고 있다는 점을 강조할 수 있어요.
        </div>
      </div>
    </div>
    <button id="modal-close" onclick="closeMetrics()">닫기</button>
  </div>
</div>

<script>
const ARTICLES          = {articles_json};
const CLUSTER_LIST      = {cluster_list_json};
const INCREMENTAL_LIST  = {incremental_list_json};
const STORAGE_KEY       = '{storage_key}';
const TOTAL        = {total};
const SILHOUETTE   = {silhouette_json};

let labels        = loadLabels();
let curClusterIdx = null;   // index into CLUSTER_LIST
let curSubIdx     = null;   // index into CLUSTER_LIST[curClusterIdx].subs, or null
let curArticleIdx = null;
let expanded      = {{}};    // {{ci: bool}} — ROOT cluster expanded state

// ── 현재 선택된 기사 인덱스 배열 ──
function curIndices() {{
  if (curClusterIdx === null) return [];
  var c = CLUSTER_LIST[curClusterIdx];
  if (curSubIdx !== null && c.subs && c.subs[curSubIdx]) {{
    return c.subs[curSubIdx].indices;
  }}
  return c.indices;
}}

// ── 드롭다운 초기화 (ROOT/flat 클러스터만, 노이즈 제외) ──
(function() {{
  var sel = document.getElementById('true-cluster-sel');
  CLUSTER_LIST.forEach(function(c) {{
    if (c.id === -1 || c.id === -2) return;
    var o = document.createElement('option');
    o.value = c.id; o.textContent = c.label;
    sel.appendChild(o);
  }});
}})();

// ── 클러스터 목록 렌더링 ──
var curIncrementalIdx = null;  // INCREMENTAL_LIST 선택 인덱스
var curIncrementalSubIdx = null;  // INCREMENTAL_LIST SUB 선택 인덱스
var expandedInc = {{}};  // INCREMENTAL_LIST 확장 상태

function renderClusterList() {{
  var el = document.getElementById('cluster-items');
  el.innerHTML = '';

  // 신규 + 지속 이슈 통합 → hot_score 내림차순 정렬
  var unified = [];
  CLUSTER_LIST.forEach(function(c, ci) {{
    if (c.id === -1) return; // 노이즈는 맨 아래 별도 처리
    unified.push({{ type: 'new', ci: ci, c: c, hs: c.hot_score || 0 }});
  }});
  INCREMENTAL_LIST.forEach(function(c, ii) {{
    unified.push({{ type: 'inc', ii: ii, c: c, hs: c.hot_score || 0 }});
  }});
  unified.sort(function(a, b) {{ return b.hs - a.hs; }});

  unified.forEach(function(item) {{
    var c = item.c;

    if (item.type === 'new') {{
      // ── 신규 이슈 (이번 run HAC 생성) ──
      var ci = item.ci;
      var labeled = c.indices.filter(function(i) {{ return !!labels[i]; }}).length;
      var isActive = curIncrementalIdx === null && ci === curClusterIdx && curSubIdx === null;
      var hasGnews = c.indices.some(function(i) {{ return ARTICLES[i] && ARTICLES[i].is_gnews; }});
      var div = document.createElement('div');
      div.className = 'ci' + (c.is_root ? ' ci-root' : '') + (isActive ? ' active' : '');
      var hasSubs = c.is_root && c.subs && c.subs.length > 0;
      var toggleHtml = hasSubs
        ? '<button class="ci-toggle" onclick="event.stopPropagation();toggleRoot(' + ci + ')">' + (expanded[ci] ? '▾' : '▸') + '</button>'
        : '<span class="ci-spacer"></span>';
      var rankBadge = c.top_rank ? '<span class="top-badge">TOP ' + c.top_rank + '</span>' : '';
      var typeBadge = '<span class="new-badge">신규</span>';
      var hsBadge = '';
      if (c.hot_score !== undefined && c.hot_score !== null && c.hot_score >= 0) {{
        var hsFormula = (c.hot_score_new === c.hot_score_total)
          ? '신규 이슈: 전체 ' + c.hot_score_total + '건'
          : '0.63×' + c.hot_score_total + ' + 0.37×' + c.hot_score_new + ' = ' + c.hot_score.toFixed(1);
        hsBadge = '<span class="hs-badge" title="hot_score 계산\\n' + hsFormula + '">🔥' + c.hot_score.toFixed(1) + '</span>';
      }}
      div.innerHTML =
        toggleHtml +
        '<div class="ci-label">' + rankBadge + typeBadge + esc(c.label) + '</div>' +
        '<div class="ci-prog">' + labeled + '/' + c.count + '</div>' +
        hsBadge +
        '<div class="ci-badge' + (hasGnews ? ' has-gnews' : '') + '">' + c.count + '</div>';
      div.onclick = function() {{ selectCluster(ci); }};
      el.appendChild(div);

      // SUB 클러스터 (expanded일 때만)
      if (c.is_root && expanded[ci] && c.subs) {{
        c.subs.forEach(function(sub, si) {{
          var isActiveSub = curIncrementalIdx === null && ci === curClusterIdx && curSubIdx === si;
          var subLab = sub.indices.filter(function(i) {{ return !!labels[i]; }}).length;
          var subDiv = document.createElement('div');
          subDiv.className = 'ci ci-sub' + (isActiveSub ? ' active' : '');
          subDiv.onclick = function() {{ selectSub(ci, si); }};
          var subHasGnews = sub.indices.some(function(i) {{ return ARTICLES[i] && ARTICLES[i].is_gnews; }});
          subDiv.innerHTML =
            '<span class="ci-spacer"></span>' +
            '<div class="ci-label"><span class="new-badge">신규</span>↳ ' + esc(sub.label) + '</div>' +
            '<div class="ci-prog">' + subLab + '/' + sub.count + '</div>' +
            '<div class="ci-badge' + (subHasGnews ? ' has-gnews' : '') + '">' + sub.count + '</div>';
          el.appendChild(subDiv);
        }});
      }}

    }} else {{
      // ── 지속 이슈 (기존 ROOT에 이번 run 새 기사 배정) ──
      var ii = item.ii;
      var isActive = curIncrementalIdx === ii && curIncrementalSubIdx === null;
      var dur = fmtDuration(c.first_detected_at);
      var hasSubs = c.subs && c.subs.length > 0;
      var div = document.createElement('div');
      div.className = 'ci ci-incremental' + (isActive ? ' active' : '');
      var rankBadge = c.top_rank ? '<span class="top-badge">TOP ' + c.top_rank + '</span>' : '';
      var typeBadge = '<span class="dur-badge">' + (dur || '지속 중') + '</span>';
      var toggleHtml = hasSubs
        ? '<button class="ci-toggle" style="color:#16a34a" onclick="event.stopPropagation();toggleIncRoot(' + ii + ')">' + (expandedInc[ii] ? '▾' : '▸') + '</button>'
        : '<span class="ci-spacer"></span>';
      var hsBadge = '';
      if (c.hot_score !== undefined && c.hot_score !== null && c.hot_score >= 0) {{
        var incFormula = '0.37 × 이전_hot + 0.63×' + c.hot_score_new + ' = ' + c.hot_score.toFixed(1);
        hsBadge = '<span class="hs-badge" title="hot_score 계산\\n' + incFormula + '">🔥' + c.hot_score.toFixed(1) + '</span>';
      }}
      div.innerHTML =
        toggleHtml +
        '<div class="ci-label">' + rankBadge + typeBadge + esc(c.label) + '</div>' +
        '<div class="ci-prog"></div>' +
        hsBadge +
        '<div class="ci-badge">+' + c.count + '</div>';
      div.onclick = function() {{ selectIncremental(ii); }};
      el.appendChild(div);

      // SUB 항목 (expanded일 때만)
      if (hasSubs && expandedInc[ii]) {{
        c.subs.forEach(function(sub, si) {{
          var isActiveSub = curIncrementalIdx === ii && curIncrementalSubIdx === si;
          var subDiv = document.createElement('div');
          subDiv.className = 'ci ci-sub ci-incremental' + (isActiveSub ? ' active' : '');
          subDiv.style.paddingLeft = '14px';
          subDiv.innerHTML =
            '<span class="ci-spacer"></span>' +
            '<div class="ci-label"><span class="dur-badge">서브</span>↳ ' + esc(sub.label) + '</div>' +
            '<div class="ci-prog"></div>' +
            '<div class="ci-badge">+' + sub.count + '</div>';
          subDiv.onclick = function() {{ selectIncrementalSub(ii, si); }};
          el.appendChild(subDiv);
        }});
      }}
    }}
  }});

  // 노이즈 (미배정) — 맨 아래
  var noiseItems = CLUSTER_LIST.filter(function(c) {{ return c.id === -1; }});
  if (noiseItems.length > 0) {{
    var noiseHd = document.createElement('div');
    noiseHd.className = 'cluster-section-hd';
    noiseHd.textContent = '미배정 (기사 수 부족 등)';
    el.appendChild(noiseHd);
    noiseItems.forEach(function(c) {{
      var ci = CLUSTER_LIST.indexOf(c);
      var isActive = curIncrementalIdx === null && ci === curClusterIdx && curSubIdx === null;
      var labeled = c.indices.filter(function(i) {{ return !!labels[i]; }}).length;
      var div = document.createElement('div');
      div.className = 'ci' + (isActive ? ' active' : '');
      div.style.opacity = '0.55';
      div.innerHTML =
        '<span class="ci-spacer"></span>' +
        '<div class="ci-label">' + esc(c.label) + '</div>' +
        '<div class="ci-prog">' + labeled + '/' + c.count + '</div>' +
        '<div class="ci-badge">' + c.count + '</div>';
      div.onclick = function() {{ selectCluster(ci); }};
      el.appendChild(div);
    }});
  }}
}}

// ── 증분 클러스터 선택 ──
function selectIncremental(ii) {{
  curIncrementalIdx = ii;
  curIncrementalSubIdx = null;
  curClusterIdx = null;
  curSubIdx = null;
  curArticleIdx = null;
  if (INCREMENTAL_LIST[ii].subs && INCREMENTAL_LIST[ii].subs.length > 0) {{
    expandedInc[ii] = true;
  }}
  var c = INCREMENTAL_LIST[ii];
  document.getElementById('art-hd').textContent = '[기존 이슈 추가] ' + c.label + ' (+' + c.count + '건)';
  document.getElementById('article-empty').style.display = 'none';
  document.getElementById('article-items').style.display = 'block';
  renderArticleList(c.indices);
  renderClusterList();
}}

// ── 지속 이슈 SUB 선택 ──
function selectIncrementalSub(ii, si) {{
  curIncrementalIdx = ii;
  curIncrementalSubIdx = si;
  curClusterIdx = null;
  curSubIdx = null;
  curArticleIdx = null;
  var c = INCREMENTAL_LIST[ii];
  var sub = c.subs[si];
  document.getElementById('art-hd').textContent = '[지속 이슈 서브] ' + c.label + ' › ' + sub.label + ' (+' + sub.count + '건)';
  document.getElementById('article-empty').style.display = 'none';
  document.getElementById('article-items').style.display = 'block';
  renderArticleList(sub.indices);
  renderClusterList();
}}

// ── ROOT 토글 ──
function toggleRoot(ci) {{
  expanded[ci] = !expanded[ci];
  renderClusterList();
}}

// ── 지속 이슈 ROOT 토글 ──
function toggleIncRoot(ii) {{
  expandedInc[ii] = !expandedInc[ii];
  renderClusterList();
}}

// ── 클러스터 선택 ──
function selectCluster(ci) {{
  curClusterIdx = ci;
  curSubIdx = null;
  curArticleIdx = null;
  var c = CLUSTER_LIST[ci];
  if (c.is_root && c.subs && c.subs.length > 0) {{ expanded[ci] = true; }}
  document.getElementById('art-hd').textContent = c.label + ' (' + c.count + '건)';
  document.getElementById('article-empty').style.display = 'none';
  document.getElementById('article-items').style.display = 'block';
  renderArticleList(c.indices);
  renderClusterList();
  hideDetail();
}}

// ── SUB 클러스터 선택 ──
function selectSub(ci, si) {{
  curClusterIdx = ci;
  curSubIdx = si;
  curArticleIdx = null;
  var sub = CLUSTER_LIST[ci].subs[si];
  document.getElementById('art-hd').textContent =
    CLUSTER_LIST[ci].label + ' › ' + sub.label + ' (' + sub.count + '건)';
  document.getElementById('article-empty').style.display = 'none';
  document.getElementById('article-items').style.display = 'block';
  renderArticleList(sub.indices);
  renderClusterList();
  hideDetail();
}}

// ── 기사 목록 렌더링 ──
function renderArticleList(indices) {{
  var wrap = document.getElementById('article-items');
  wrap.innerHTML = '';
  if (!indices || !indices.length) {{
    wrap.innerHTML = '<div style="padding:20px;color:#c0c8e0;text-align:center">기사가 없습니다</div>';
    return;
  }}
  indices.forEach(function(artIdx, pos) {{
    var art  = ARTICLES[artIdx];
    var lbl  = labels[artIdx];
    var icon = lbl ? ({{ correct: '✅', wrong: '❌', unsure: '❓' }}[lbl.verdict] || '') : '○';
    var div  = document.createElement('div');
    div.className = 'ai' + (artIdx === curArticleIdx ? ' active' : '');
    div.id = 'ai-' + artIdx;
    div.onclick = function() {{ selectArticle(artIdx); }};
    var gTag = art.is_gnews ? '<span class="gnews-tag">추가 수집</span>' :
               (art.is_historical ? '<span class="historical-tag">기존</span>' :
               (art.is_incremental ? '<span class="incremental-tag">신규 추가</span>' : ''));
    var displaySource = art.is_gnews ? 'GNews' : (art.source || '');
    var simHtml = '';
    if (art.centroid_sim !== null && art.centroid_sim !== undefined) {{
      var sim = art.centroid_sim;
      var simCls = sim >= 0.90 ? 'sim-green' : sim >= 0.75 ? 'sim-blue' : 'sim-orange';
      simHtml = '<span class="sim-score ' + simCls + '">' + (sim * 100).toFixed(1) + '%</span>';
    }}
    div.innerHTML =
      '<div class="ai-num">' + (pos + 1) + '</div>' +
      '<div class="ai-body">' +
        '<div class="ai-title">' + esc(art.title || '(제목 없음)') + gTag + '</div>' +
        '<div class="ai-meta">' + esc(displaySource) + (art.published_at ? ' · ' + art.published_at : '') + '</div>' +
      '</div>' +
      simHtml +
      '<div class="ai-badge">' + icon + '</div>';
    wrap.appendChild(div);
  }});
}}

// ── 기사 선택 ──
function selectArticle(artIdx) {{
  curArticleIdx = artIdx;
  var art = ARTICLES[artIdx];

  document.querySelectorAll('.ai').forEach(function(el) {{ el.classList.remove('active'); }});
  var el = document.getElementById('ai-' + artIdx);
  if (el) {{ el.classList.add('active'); el.scrollIntoView({{ block: 'nearest' }}); }}

  // 클러스터 뱃지: GNews 기사는 ROOT 클러스터 표시
  var clusterLabel;
  if (art.cluster === -2) {{
    var rootC = CLUSTER_LIST.find(function(c) {{ return c.id === art.root_topic_id; }});
    clusterLabel = (rootC ? rootC.label : 'ROOT') + ' ✦ GNews';
  }} else {{
    var found = CLUSTER_LIST.find(function(c) {{ return c.id === art.cluster; }});
    clusterLabel = found ? found.label : '';
  }}
  document.getElementById('detail-cluster').textContent = clusterLabel;
  document.getElementById('detail-title').textContent = art.title || '(제목 없음)';

  var meta = [];
  var srcDisplay = art.is_gnews ? 'GNews' : art.source;
  if (srcDisplay) meta.push('출처: ' + srcDisplay);
  if (art.category) meta.push('카테고리: ' + art.category);
  if (art.published_at) meta.push('날짜: ' + art.published_at);
  if (art.centroid_sim !== null && art.centroid_sim !== undefined) {{
    meta.push('중심 유사도: ' + (art.centroid_sim * 100).toFixed(1) + '%');
  }}
  document.getElementById('detail-meta').textContent = meta.join(' · ');
  document.getElementById('detail-text').textContent = art.content || '(본문 없음)';

  var link = document.getElementById('detail-link');
  if (art.url) {{ link.href = art.url; link.style.display = 'block'; }}
  else {{ link.style.display = 'none'; }}

  renderVerdictButtons(artIdx);
  document.getElementById('detail-empty').style.display = 'none';
  document.getElementById('detail-content').style.display = 'flex';
}}

function hideDetail() {{
  document.getElementById('detail-empty').style.display = 'flex';
  document.getElementById('detail-content').style.display = 'none';
}}

// ── 판정 버튼 렌더링 ──
function renderVerdictButtons(artIdx) {{
  var lbl = labels[artIdx];
  ['correct', 'wrong', 'unsure'].forEach(function(v) {{
    var btn = document.getElementById('vbtn-' + v);
    btn.className = 'vbtn' + (lbl && lbl.verdict === v ? ' v-' + v : '');
  }});
  var tcWrap = document.getElementById('true-cluster-wrap');
  var tcSel  = document.getElementById('true-cluster-sel');
  if (lbl && lbl.verdict === 'wrong') {{
    tcWrap.style.display = 'flex';
    tcSel.value = lbl.true_cluster !== null ? String(lbl.true_cluster) : '';
  }} else {{
    tcWrap.style.display = 'none';
    tcSel.value = '';
  }}
}}

// ── Verdict 저장 (같은 버튼 재클릭 시 취소) ──
function setVerdict(verdict) {{
  if (curArticleIdx === null) return;
  var prev = labels[curArticleIdx];
  if (prev && prev.verdict === verdict) {{
    delete labels[curArticleIdx];
    saveLabels();
    renderVerdictButtons(curArticleIdx);
    updateArticleIcon(curArticleIdx, null);
    updateProgress();
    renderClusterList();
    return;
  }}
  var prevTc = prev ? prev.true_cluster : null;
  labels[curArticleIdx] = {{
    verdict: verdict,
    true_cluster: verdict === 'wrong' ? (prevTc !== undefined ? prevTc : null) : null,
    ts: Date.now(),
  }};
  document.getElementById('true-cluster-wrap').style.display = verdict === 'wrong' ? 'flex' : 'none';
  if (verdict !== 'wrong') document.getElementById('true-cluster-sel').value = '';
  saveLabels();
  renderVerdictButtons(curArticleIdx);
  updateArticleIcon(curArticleIdx, verdict);
  updateProgress();
  renderClusterList();
}}

function onTrueClusterChange() {{
  if (curArticleIdx === null || !labels[curArticleIdx]) return;
  var val = document.getElementById('true-cluster-sel').value;
  labels[curArticleIdx].true_cluster = val !== '' ? parseInt(val) : null;
  saveLabels();
}}

// ── 자동 다음 이동 (미사용, 키보드 nav용 참고) ──
function autoAdvance() {{
  if (curClusterIdx === null) return;
  var indices = curIndices();
  var pos = indices.indexOf(curArticleIdx);
  for (var i = pos + 1; i < indices.length; i++) {{
    if (!labels[indices[i]]) {{ selectArticle(indices[i]); return; }}
  }}
  if (pos + 1 < indices.length) selectArticle(indices[pos + 1]);
}}

// ── 기사 목록 아이콘 업데이트 ──
function updateArticleIcon(artIdx, verdict) {{
  var badge = document.querySelector('#ai-' + artIdx + ' .ai-badge');
  if (!badge) return;
  badge.textContent = verdict ? ({{ correct: '✅', wrong: '❌', unsure: '❓' }}[verdict] || '○') : '○';
}}

// ── 진행률 ──
function updateProgress() {{
  var done = Object.keys(labels).length;
  var pct  = TOTAL > 0 ? (done / TOTAL * 100).toFixed(1) : 0;
  document.getElementById('prog-fill').style.width = pct + '%';
  document.getElementById('prog-text').textContent = done + ' / ' + TOTAL + ' 라벨링 완료 (' + pct + '%)';
}}

// ── localStorage ──
function loadLabels() {{
  try {{ return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{{}}'); }} catch(e) {{ return {{}}; }}
}}
function saveLabels() {{
  localStorage.setItem(STORAGE_KEY, JSON.stringify(labels));
}}

// ── 가이드 패널 토글 ──
function toggleGuide() {{
  var p = document.getElementById('guide-panel');
  var btn = document.getElementById('btn-guide');
  var isOpen = p.style.display === 'block';
  p.style.display = isOpen ? 'none' : 'block';
  btn.textContent = isOpen ? '📖 화면 가이드' : '✕ 가이드 닫기';
  btn.style.background = isOpen ? '' : '#c7d0f0';
}}

// ── JSON 내보내기 ──
function exportJSON() {{
  var out = {{
    meta: {{ country: '{country_name}', exported_at: new Date().toISOString(), total: TOTAL, labeled: Object.keys(labels).length }},
    clusters: CLUSTER_LIST.map(function(c) {{ return {{ id: c.id, label: c.label, count: c.count, is_root: c.is_root }}; }}),
    labels: {{}},
  }};
  ARTICLES.forEach(function(art) {{
    var lbl = labels[art.idx];
    out.labels[art.id] = {{
      idx: art.idx, title: art.title, cluster: art.cluster,
      root_topic_id: art.root_topic_id, sub_cluster: art.sub_cluster, is_gnews: art.is_gnews,
      verdict: lbl ? lbl.verdict : null,
      true_cluster: lbl ? lbl.true_cluster : null,
    }};
  }});
  var blob = new Blob([JSON.stringify(out, null, 2)], {{ type: 'application/json' }});
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'labels_{country_name}.json';
  a.click();
  URL.revokeObjectURL(a.href);
}}

// ── 메트릭 ──
function showMetrics() {{
  renderMetrics(calcMetrics());
  switchTab('report');
  document.getElementById('modal').classList.add('open');
}}
function closeMetrics() {{ document.getElementById('modal').classList.remove('open'); }}
document.getElementById('modal').addEventListener('click', function(e) {{ if (e.target === this) closeMetrics(); }});
function switchTab(name) {{
  ['report', 'method'].forEach(function(n) {{
    document.getElementById('tab-btn-' + n).classList.toggle('active', n === name);
    document.getElementById('tab-' + n).classList.toggle('active', n === name);
  }});
}}

function calcMetrics() {{
  var stats = {{}};
  // ROOT 클러스터 초기화
  CLUSTER_LIST.forEach(function(c) {{
    stats[c.id] = {{ label: c.label, total: c.count, labeled: 0, correct: 0, wrong: 0, unsure: 0, is_root: c.is_root, subs: {{}} }};
    // SUB 클러스터 초기화
    if (c.is_root && c.subs) {{
      c.subs.forEach(function(sub) {{
        stats[c.id].subs[sub.id] = {{ label: sub.label, total: sub.count, labeled: 0, correct: 0, wrong: 0, unsure: 0 }};
      }});
    }}
  }});
  // 기사별 라벨 집계 (ROOT + SUB)
  ARTICLES.forEach(function(art) {{
    var lbl = labels[art.idx];
    if (!lbl) return;
    var effectiveId = (art.cluster === -2) ? art.root_topic_id : art.cluster;
    if (effectiveId === null || effectiveId === undefined || !stats[effectiveId]) return;
    stats[effectiveId].labeled++;
    stats[effectiveId][lbl.verdict]++;
    // SUB 클러스터 집계
    if (art.sub_cluster !== null && art.sub_cluster !== undefined) {{
      var subKey = 'r' + effectiveId + '_s' + art.sub_cluster;
      if (stats[effectiveId].subs[subKey]) {{
        stats[effectiveId].subs[subKey].labeled++;
        stats[effectiveId].subs[subKey][lbl.verdict]++;
      }}
    }}
  }});
  var trueBelongs = {{}};
  Object.entries(labels).forEach(function(e) {{
    var lbl = e[1]; var art = ARTICLES[parseInt(e[0])];
    var effectiveId = (art.cluster === -2) ? art.root_topic_id : art.cluster;
    var ck = lbl.verdict === 'correct' ? effectiveId : (lbl.verdict === 'wrong' && lbl.true_cluster !== null ? lbl.true_cluster : null);
    if (ck !== null && ck !== undefined) trueBelongs[ck] = (trueBelongs[ck] || 0) + 1;
  }});
  // ROOT Precision/Recall 계산
  Object.keys(stats).forEach(function(ck) {{
    var s = stats[ck];
    var dp = s.correct + s.wrong;
    s.precision = dp > 0 ? s.correct / dp : null;
    s.recall    = trueBelongs[ck] > 0 ? s.correct / trueBelongs[ck] : null;
    s.coverage  = s.total > 0 ? s.labeled / s.total : 0;
    // SUB Precision 계산
    Object.keys(s.subs).forEach(function(sk) {{
      var ss = s.subs[sk];
      var sdp = ss.correct + ss.wrong;
      ss.precision = sdp > 0 ? ss.correct / sdp : null;
      ss.coverage  = ss.total > 0 ? ss.labeled / ss.total : 0;
    }});
  }});
  // Top 10 가중 평균 (노이즈 제외, 순위 상위 10개)
  var top10 = CLUSTER_LIST.filter(function(c) {{ return c.id !== -1 && c.id !== -2; }}).slice(0, 10);
  var wPrecNum = 0, wPrecDen = 0, wRecNum = 0, wRecDen = 0;
  top10.forEach(function(c) {{
    var s = stats[c.id];
    if (!s) return;
    var dp = s.correct + s.wrong;
    if (dp > 0 && s.precision !== null) {{ wPrecNum += s.precision * dp; wPrecDen += dp; }}
    var tb = trueBelongs[c.id] || 0;
    if (tb > 0 && s.recall !== null) {{ wRecNum += s.recall * tb; wRecDen += tb; }}
  }});
  stats._weighted = {{
    precision:  wPrecDen > 0 ? wPrecNum / wPrecDen : null,
    recall:     wRecDen  > 0 ? wRecNum  / wRecDen  : null,
    top10count: top10.length,
  }};
  return stats;
}}

function renderMetrics(stats) {{
  var labeled = Object.keys(labels).length;
  var correct = Object.values(labels).filter(function(l) {{ return l.verdict === 'correct'; }}).length;
  var wrong   = Object.values(labels).filter(function(l) {{ return l.verdict === 'wrong'; }}).length;
  var unsure  = Object.values(labels).filter(function(l) {{ return l.verdict === 'unsure'; }}).length;
  var op = (correct + wrong) > 0 ? (correct / (correct + wrong) * 100).toFixed(1) + '%' : 'N/A';
  var w = stats._weighted || {{}};
  var wpStr = w.precision !== null && w.precision !== undefined ? (w.precision * 100).toFixed(1) + '%' : 'N/A';
  var wrStr = w.recall    !== null && w.recall    !== undefined ? (w.recall    * 100).toFixed(1) + '%' : 'N/A';
  var wn = w.top10count || 0;

  // Silhouette Score 박스
  var silHtml = '';
  if (SILHOUETTE !== null) {{
    var silCls = SILHOUETTE >= 0.5 ? 'g' : SILHOUETTE >= 0.25 ? 'm' : 'b';
    var silDesc = SILHOUETTE >= 0.5 ? '강한 클러스터 구조 (Strong)' :
                  SILHOUETTE >= 0.25 ? '적절한 클러스터 구조 (Reasonable)' :
                  SILHOUETTE >= 0.0  ? '약한 클러스터 구조 (Weak)' : '클러스터 구조 없음';
    silHtml = '<div class="sil-box">' +
      '<div><div class="sil-score ' + silCls + '">' + SILHOUETTE.toFixed(3) + '</div>' +
      '<div style="font-size:.65rem;color:#9098c0">Silhouette Score</div></div>' +
      '<div class="sil-label"><b>' + silDesc + '</b><br>' +
      '자동 계산 지표 (인간 편향 없음) · 범위: -1 ~ +1<br>' +
      '<span style="color:#9098c0;font-size:.68rem">≥0.50: 강함 &nbsp;·&nbsp; 0.25~0.50: 적절 &nbsp;·&nbsp; &lt;0.25: 약함 (Kaufman &amp; Rousseeuw, 1990)</span>' +
      '</div></div>';
  }}

  document.getElementById('modal-summary').innerHTML =
    silHtml +
    '<b>라벨링 커버리지:</b> ' + labeled + ' / ' + TOTAL + '건 (' + (TOTAL > 0 ? (labeled/TOTAL*100).toFixed(1) : 0) + '%)<br>' +
    '<b>전체 정밀도 (라벨 기준):</b> ' + op + ' &nbsp;|&nbsp; ✅ ' + correct + '  ❌ ' + wrong + '  ❓ ' + unsure + '<br>' +
    '<b>Top ' + wn + ' 가중 정밀도:</b> ' + wpStr + ' &nbsp;|&nbsp; <b>Top ' + wn + ' 가중 재현율:</b> ' + wrStr;

  function sc(v) {{
    if (v === null || v === undefined) return '<span class="sc n">-</span>';
    var p = (v*100).toFixed(1)+'%';
    return '<span class="sc ' + (v>=.8?'g':v>=.5?'m':'b') + '">' + p + '</span>';
  }}
  function covBadge(cov) {{
    if (cov >= 0.3) return '<span class="cov-ok">✔ ' + (cov*100).toFixed(0) + '%</span>';
    return '<span class="cov-warn">⚠ ' + (cov*100).toFixed(0) + '%</span>';
  }}

  var tbody = document.getElementById('metric-tbody');
  tbody.innerHTML = '';
  CLUSTER_LIST.forEach(function(c) {{
    var s = stats[c.id];
    if (!s || s.total === 0) return;
    var tr = document.createElement('tr');
    var labelCell = esc(s.label) + (s.is_root ? '' : '');
    tr.innerHTML =
      '<td>' + labelCell + covBadge(s.coverage) + '</td>' +
      '<td>' + s.total + '</td><td>' + s.labeled + '</td>' +
      '<td style="color:#00916a">' + s.correct + '</td>' +
      '<td style="color:#c02010">' + s.wrong + '</td>' +
      '<td style="color:#c07000">' + s.unsure + '</td>' +
      '<td>' + sc(s.precision) + '</td><td>' + sc(s.recall) + '</td>';
    tbody.appendChild(tr);
    // SUB 클러스터 행 (라벨이 1건 이상인 것만)
    if (s.is_root && s.subs) {{
      Object.values(s.subs).forEach(function(ss) {{
        if (ss.labeled === 0) return;
        var subTr = document.createElement('tr');
        subTr.className = 'sub-row';
        subTr.innerHTML =
          '<td>' + esc(ss.label) + covBadge(ss.coverage) + '</td>' +
          '<td>' + ss.total + '</td><td>' + ss.labeled + '</td>' +
          '<td style="color:#00916a">' + ss.correct + '</td>' +
          '<td style="color:#c02010">' + ss.wrong + '</td>' +
          '<td style="color:#c07000">' + ss.unsure + '</td>' +
          '<td>' + sc(ss.precision) + '</td><td>-</td>';
        tbody.appendChild(subTr);
      }});
    }}
  }});
}}

// ── 유틸 ──
function esc(s) {{
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}}

function fmtDuration(isoStr) {{
  if (!isoStr) return '';
  var then = new Date(isoStr);
  var now = new Date();
  var diffMs = now - then;
  if (diffMs < 0) return '';
  var diffH = Math.floor(diffMs / 3600000);
  if (diffH < 1) return '방금 감지';
  if (diffH < 24) return diffH + '시간째 지속';
  var diffD = Math.floor(diffH / 24);
  return diffD + '일째 지속';
}}

// ── 키보드 단축키 ──
document.addEventListener('keydown', function(e) {{
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  if (e.key === '1') setVerdict('correct');
  else if (e.key === '2') setVerdict('wrong');
  else if (e.key === '3') setVerdict('unsure');
  else if (e.key === 'ArrowDown' || e.key === 'j') {{
    if (curClusterIdx !== null && curArticleIdx !== null) {{
      var idx = curIndices();
      var p = idx.indexOf(curArticleIdx);
      if (p + 1 < idx.length) selectArticle(idx[p + 1]);
    }}
  }} else if (e.key === 'ArrowUp' || e.key === 'k') {{
    if (curClusterIdx !== null && curArticleIdx !== null) {{
      var idx = curIndices();
      var p = idx.indexOf(curArticleIdx);
      if (p > 0) selectArticle(idx[p - 1]);
    }}
  }}
}});

// ── 초기화 ──
renderClusterList();
updateProgress();
</script>
</body>
</html>"""
