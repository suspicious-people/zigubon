import json
import logging
import os
import warnings
from datetime import datetime

warnings.filterwarnings("ignore", message="n_jobs value.*random_state", category=UserWarning)

import numpy as np
import plotly.graph_objects as go
import pandas as pd
from umap import UMAP

from app.collection.models import Article

logger = logging.getLogger("ai_service")

_REPORTS_BASE = os.path.join(os.path.dirname(__file__), "..", "..", "reports", "clustering")

_PALETTE = [
    "#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#59a14f",
    "#edc948", "#b07aa1", "#ff9da7", "#9c755f", "#bab0ac",
]


def _compute_2d_umap(embeddings: np.ndarray) -> np.ndarray:
    n = len(embeddings)
    if n < 4:
        np.random.seed(42)
        return np.random.randn(n, 2) * 0.1
    n_neighbors = min(15, max(2, n - 1))
    try:
        return UMAP(
            n_components=2, n_neighbors=n_neighbors, min_dist=0.1,
            metric="cosine", random_state=42,
        ).fit_transform(embeddings)
    except Exception:
        from sklearn.decomposition import PCA
        return PCA(n_components=2).fit_transform(embeddings)


def _build_scatter_fig(
    articles: list[Article],
    embs_2d: np.ndarray,
    topics: list[int],
    topic_titles: dict[int, str],
    title_str: str,
    topic_keywords: dict[int, str] | None = None,
    height: int = 600,
) -> go.Figure:
    from collections import Counter
    topic_count_map = Counter(t for t in topics if t != -1)
    labels = [
        "노이즈" if t == -1
        else topic_titles.get(t, f"기타 이슈 ({topic_count_map.get(t, 0)}건)")
        for t in topics
    ]
    label_counts = Counter(l for l in labels if l != "노이즈")
    unique_issues = sorted(label_counts.keys(), key=lambda l: label_counts[l], reverse=True)
    color_map = {issue: _PALETTE[i % len(_PALETTE)] for i, issue in enumerate(unique_issues)}
    color_map["노이즈"] = "#cccccc"

    kw_by_label: dict[str, str] = {}
    if topic_keywords:
        for tid, kw in topic_keywords.items():
            lbl = topic_titles.get(tid, f"이슈 {tid}")
            kw_by_label[lbl] = ", ".join(kw.split())

    art_titles = [a.title[:60] + "..." if len(a.title) > 60 else a.title for a in articles]
    sources = [getattr(a, "source_name", "") or "" for a in articles]
    categories = [getattr(a, "category", "") or "" for a in articles]
    urls = [a.url for a in articles]
    collection_types = ["보강수집" if getattr(a, "category", "") == "EXTRA" else "원본 수집" for a in articles]
    keywords_col = [kw_by_label.get(lbl, "") for lbl in labels]

    df = pd.DataFrame({
        "x": embs_2d[:, 0], "y": embs_2d[:, 1],
        "이슈": labels, "수집유형": collection_types,
        "제목": art_titles, "카테고리": categories, "출처": sources,
        "url": urls, "키워드": keywords_col,
    })

    fig = go.Figure()
    symbol_map = {"원본 수집": "circle", "보강수집": "star"}

    for issue in list(unique_issues) + ["노이즈"]:
        for ctype, symbol in symbol_map.items():
            mask = (df["이슈"] == issue) & (df["수집유형"] == ctype)
            subset = df[mask]
            if subset.empty:
                continue
            show_legend = (ctype == "원본 수집")
            kw_line = f"<b>키워드:</b> {subset['키워드'].iloc[0]}<br>" if subset["키워드"].iloc[0] else ""
            fig.add_trace(go.Scatter(
                x=subset["x"], y=subset["y"],
                mode="markers",
                name=issue if show_legend else f"{issue} (보강)",
                legendgroup=issue,
                showlegend=show_legend,
                marker=dict(
                    symbol=symbol,
                    size=8 if ctype == "보강수집" else 6,
                    color=color_map[issue],
                    opacity=0.9 if ctype == "보강수집" else 0.7,
                    line=dict(width=1, color="white") if ctype == "보강수집" else dict(width=0),
                ),
                customdata=subset[["url", "제목"]].values,
                hovertemplate=(
                    f"<b>이슈:</b> {issue}<br>"
                    f"{kw_line}"
                    f"<b>수집유형:</b> {ctype}<br>"
                    "<b>출처:</b> %{text}<br>"
                    "<b>카테고리:</b> %{meta}<br>"
                    "<b>제목:</b> %{customdata[1]}<br>"
                    "<extra></extra>"
                ),
                text=subset["출처"].values,
                meta=subset["카테고리"].values,
            ))

    fig.add_trace(go.Scatter(
        x=[None], y=[None], mode="markers",
        name="★ 보강수집",
        marker=dict(symbol="star", size=10, color="#888", line=dict(width=1, color="white")),
        showlegend=True,
    ))
    fig.update_layout(
        title=title_str,
        height=height,
        legend_title_text="이슈 (클릭: 숨기기 / 더블클릭: 단독 보기)",
        hoverlabel=dict(bgcolor="white", font_size=12),
        xaxis=dict(title="UMAP 1", showgrid=False, zeroline=False),
        yaxis=dict(title="UMAP 2", showgrid=False, zeroline=False),
        margin=dict(l=40, r=40, t=50, b=40),
    )
    return fig


def visualize_full_analysis(
    articles: list[Article],
    embeddings: np.ndarray,
    first_topics: list[int],
    first_topic_titles: dict[int, str],
    first_topic_keywords: dict[int, str] | None,
    second_data: list[dict],
    country_name: str,
    run_id: int | None = None,
    run_dir: str | None = None,
) -> str | None:
    """
    국가별 단일 HTML 생성.
    - 상단: 1차 클러스터링 산점도 (BERTopic)
    - 하단: 이슈 클릭 또는 드롭다운 선택 시 해당 ROOT 이슈의 2차 클러스터링 산점도 표시

    second_data: list of {
        "root_title": str,
        "arts": list[Article],
        "embs": np.ndarray,
        "sub_topics": list[int],
        "sub_topic_titles": dict[int, str],
    }
    """
    try:
        folder_name = run_dir or datetime.now().strftime("%Y%m%d_%H%M")
        reports_dir = os.path.join(_REPORTS_BASE, folder_name)
        os.makedirs(reports_dir, exist_ok=True)
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        div_1st = f"chart_1st_{timestamp}"

        # ── 1차 차트 ──────────────────────────────────────────
        embs_1st_2d = _compute_2d_umap(embeddings)
        fig_1st = _build_scatter_fig(
            articles, embs_1st_2d, first_topics, first_topic_titles,
            f"{country_name} — 1차 클러스터링 (HDBSCAN)",
            topic_keywords=first_topic_keywords,
            height=620,
        )
        click_js = f"""
document.getElementById('{div_1st}').on('plotly_click', function(data) {{
    var issue = data.points[0].data.legendgroup;
    if (issue) {{
        var sel = document.getElementById('issue-selector');
        sel.value = issue;
        showSecondChart(issue);
        document.getElementById('second-section').scrollIntoView({{behavior:'smooth'}});
    }}
}});
"""
        html_1st = fig_1st.to_html(full_html=False, div_id=div_1st, post_script=click_js)

        # ── 2차 차트 (ROOT 이슈별) ───────────────────────────
        second_sections: list[dict] = []
        issue_ids: dict[str, str] = {}

        for i, item in enumerate(second_data):
            root_title = item["root_title"]
            arts_2 = item["arts"]
            embs_2 = item["embs"]
            sub_topics_2 = item["sub_topics"]
            sub_topic_titles_2 = item["sub_topic_titles"]

            wrapper_id = f"second_wrapper_{i}_{timestamp}"
            issue_ids[root_title] = wrapper_id

            if len(arts_2) >= 4 and any(t != -1 for t in sub_topics_2):
                embs_2_2d = _compute_2d_umap(embs_2)
                fig_2 = _build_scatter_fig(
                    arts_2, embs_2_2d, sub_topics_2, sub_topic_titles_2,
                    f"2차 클러스터링 (DBSCAN) — {root_title}",
                    height=550,
                )
                div_2 = f"chart_2nd_{i}_{timestamp}"
                click_js_2 = f"""
document.getElementById('{div_2}').on('plotly_click', function(data) {{
    var url = data.points[0].customdata && data.points[0].customdata[0];
    if (url) window.open(url, '_blank');
}});
"""
                html_2 = fig_2.to_html(full_html=False, div_id=div_2, post_script=click_js_2)
            else:
                html_2 = "<p style='color:#888;padding:20px'>서브 클러스터가 없거나 기사 수가 너무 적습니다.</p>"

            second_sections.append({
                "root_title": root_title,
                "wrapper_id": wrapper_id,
                "html": html_2,
            })

        # ── 드롭다운 옵션 ───────────────────────────────────
        options_html = "\n".join(
            f'<option value="{s["root_title"]}">{s["root_title"]}</option>'
            for s in second_sections
        )
        second_divs_html = "\n".join(
            f'<div id="{s["wrapper_id"]}" class="second-chart" style="display:none">{s["html"]}</div>'
            for s in second_sections
        )
        issue_ids_json = json.dumps(issue_ids, ensure_ascii=False)
        run_label = f"run #{run_id}" if run_id else ""

        full_html = f"""<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <title>{country_name} 클러스터링 분석</title>
  <style>
    body {{ font-family: 'Segoe UI', sans-serif; margin: 0; padding: 24px; background: #f5f5f5; }}
    .header {{ margin-bottom: 12px; }}
    .header h1 {{ margin: 0 0 4px; font-size: 24px; color: #111; }}
    .header p  {{ margin: 0; font-size: 13px; color: #888; }}
    .guide {{
      background: #fff; border: 1px solid #e0e0e0; border-radius: 8px;
      padding: 18px 24px; margin-bottom: 20px;
    }}
    .guide h2 {{ margin: 0 0 10px; font-size: 15px; color: #333; }}
    .guide ul  {{ margin: 0; padding-left: 20px; color: #555; font-size: 13px; line-height: 1.9; }}
    .section-title {{ font-size: 17px; font-weight: 600; color: #222; margin: 28px 0 8px; }}
    .section-sub   {{ font-size: 13px; color: #777; margin-bottom: 10px; }}
    .chart-box     {{ background: #fff; border: 1px solid #e0e0e0; border-radius: 8px; padding: 8px; margin-bottom: 24px; }}
    #issue-selector {{
      font-size: 14px; padding: 7px 12px; border: 1px solid #ccc;
      border-radius: 6px; margin-bottom: 12px; min-width: 320px;
    }}
    .tag {{ display:inline-block; padding:1px 8px; border-radius:4px; font-size:12px; font-weight:bold; margin-right:4px; }}
    .tag-extra  {{ background:#fef9c3; color:#92400e; }}
    .tag-cluster {{ background:#dbeafe; color:#1d4ed8; }}
    .tag-noise  {{ background:#e0e0e0; color:#666; }}
  </style>
  <script>
    const ISSUE_IDS = {issue_ids_json};
    function showSecondChart(issueTitle) {{
      document.querySelectorAll('.second-chart').forEach(function(d) {{ d.style.display = 'none'; }});
      document.getElementById('selected-issue-label').textContent = issueTitle || '이슈를 선택하세요';
      if (!issueTitle || !ISSUE_IDS[issueTitle]) return;
      var el = document.getElementById(ISSUE_IDS[issueTitle]);
      if (el) el.style.display = 'block';
    }}
  </script>
</head>
<body>
  <div class="header">
    <h1>🌍 {country_name} — 클러스터링 분석</h1>
    <p>{run_label}</p>
  </div>

  <div class="guide">
    <h2>📊 시각화 읽는 법</h2>
    <ul>
      <li><b>각 점(● / ★)</b>은 기사 한 건. <b>● 원형</b> = 원본 수집, <b>★ 별형</b> = <span class="tag tag-extra">보강수집</span> (출처는 hover로 확인)</li>
      <li><b>거리가 가까운 점 = 내용이 비슷한 기사</b>. x·y축 수치 자체는 의미 없음.</li>
      <li><span class="tag tag-cluster">색깔</span> = 이슈 클러스터. <span class="tag tag-noise">회색</span> = 어느 이슈에도 속하지 못한 노이즈.</li>
      <li>덩어리가 뭉치고 색이 뚜렷하게 분리될수록 클러스터링이 잘 된 것.</li>
      <li><b>마우스 hover</b> → 제목·출처·카테고리 확인 / <b>점 클릭</b> → 원문 이동</li>
      <li><b>범례 클릭</b> → 이슈 숨기기·보이기 / <b>범례 더블클릭</b> → 해당 이슈만 단독 표시</li>
      <li>⬇ <b>1차 차트에서 이슈 점을 클릭</b>하거나 드롭다운을 선택하면 해당 이슈의 2차 클러스터링 결과를 확인할 수 있습니다.</li>
    </ul>
  </div>

  <div class="guide" style="display:flex; gap:32px; align-items:flex-start;">
    <div style="flex:1;">
      <h2>① 1차 클러스터링 파이프라인</h2>
      <ol style="margin:0; padding-left:20px; color:#555; font-size:13px; line-height:2.1;">
        <li>
          <b>입력:</b> 수집된 기사의 전처리 텍스트 (<code>clean_text</code>) — 국가별로 분리
        </li>
        <li>
          <b>임베딩</b> — <code>paraphrase-multilingual-MiniLM-L12-v2</code> (sentence-transformers)<br>
          <span style="color:#888">50개 이상 언어를 단일 벡터 공간에 매핑. 출력: (N, 384) float32</span>
        </li>
        <li>
          <b>차원 축소</b> — 직접 import한 <code>UMAP</code>으로 384차원 → 5차원 축소<br>
          <span style="color:#888">n_neighbors=15, min_dist=0.0, metric=cosine, random_state=42</span>
        </li>
        <li>
          <b>군집화</b> — 직접 import한 <code>HDBSCAN</code>으로 밀도 기반 군집화<br>
          <span style="color:#888">min_cluster_size=2~5 (기사 수에 따라 조정), metric=euclidean<br>
          위 UMAP·HDBSCAN 모델을 BERTopic에 주입 → <code>fit_transform(texts, embeddings)</code></span>
        </li>
        <li>
          <b>키워드 추출</b> — BERTopic <code>c-TF-IDF</code>로 군집별 대표 키워드 5개 추출<br>
          <span style="color:#888">언어별 불용어(한/영/일/아랍어) 적용, min_df=2, max_df=0.9</span>
        </li>
        <li>
          <b>이슈명 생성</b> — Gemini에 군집 내 기사 제목 최대 10개 전달 → 한국어 헤드라인 생성<br>
          <span style="color:#888">생성 실패 시 지배적 카테고리 기반 fallback 제목 사용</span>
        </li>
      </ol>
    </div>
    <div style="flex:1;">
      <h2>② 2차 클러스터링 파이프라인</h2>
      <ol style="margin:0; padding-left:20px; color:#555; font-size:13px; line-height:2.1;">
        <li>
          <b>입력:</b> ROOT 이슈에 배정된 기사들 + 해당 임베딩 벡터
        </li>
        <li>
          <b>보강수집</b> — ROOT 이슈 기사 수 &lt; 50건이면 GNews API로 현지어 키워드 검색<br>
          <span style="color:#888">Gemini가 생성한 현지어 search_query로 최대 50건 추가 수집 (★ 별형)</span>
        </li>
        <li>
          <b>보강 필터링</b> — 보강 기사 임베딩과 ROOT 이슈 centroid(평균 벡터) 간 코사인 유사도 계산<br>
          <span style="color:#888">유사도 &lt; 0.7인 기사는 관련성 부족으로 제외</span>
        </li>
        <li>
          <b>군집화</b> — 직접 import한 <code>DBSCAN</code>으로 서브 군집화<br>
          <span style="color:#888">eps=0.32, min_samples=2, metric=cosine<br>
          -1 레이블(노이즈)은 서브 이슈로 편입하지 않음</span>
        </li>
        <li>
          <b>이슈명 생성</b> — Gemini에 서브 군집 내 기사 제목 최대 5개 전달 → 한국어 헤드라인 생성
        </li>
      </ol>
    </div>
  </div>

  <!-- 1차 클러스터링 -->
  <div class="section-title">① 1차 클러스터링 — HDBSCAN</div>
  <div class="section-sub">전체 기사를 주제별로 묶은 결과. 색깔 = ROOT 이슈 (Top 1이 기사 수가 가장 많음) · 키워드는 BERTopic c-TF-IDF 추출</div>
  <div class="chart-box">{html_1st}</div>

  <!-- 2차 클러스터링 -->
  <div id="second-section">
    <div class="section-title">② 2차 클러스터링 — DBSCAN &nbsp;·&nbsp; <span id="selected-issue-label" style="color:#4e79a7">이슈를 클릭하거나 선택하세요</span></div>
    <div class="section-sub">선택한 ROOT 이슈 내 기사들을 더 세분화한 서브 클러스터 결과. ★ 별형은 보강수집 기사.</div>
    <select id="issue-selector" onchange="showSecondChart(this.value)">
      <option value="">— ROOT 이슈 선택 —</option>
      {options_html}
    </select>
    {second_divs_html}
  </div>

  <script>
  // 점 클릭 시 원문 이동 (1차)
  document.getElementById('{div_1st}').on('plotly_click', function(data) {{
    var url = data.points[0].customdata && data.points[0].customdata[0];
    if (url) window.open(url, '_blank');
  }});
  </script>
</body>
</html>"""

        filename = f"{country_name}.html"
        path = os.path.join(reports_dir, filename)
        with open(path, "w", encoding="utf-8") as f:
            f.write(full_html)

        logger.info("[visualizer] %s 전체 분석 시각화 저장 완료: %s", country_name, path)
        return path

    except Exception as e:
        logger.error("[visualizer] 시각화 생성 실패 (%s): %s", country_name, e)
        return None


def save_hac_dendrogram(
    hac_meta: dict,
    root_names: dict[int, str],
    country_name: str,
    run_dir: str,
) -> str | None:
    """
    HAC 병합 트리를 인터랙티브 HTML 덴드로그램으로 저장.

    - X축: 병합 거리 (낮을수록 더 유사)
    - Y축(leaf): 각 SUB 클러스터의 대표 기사 제목
    - 브랜치 색상: 같은 ROOT 안의 병합은 ROOT 색상, ROOT 경계를 넘는 병합은 회색
    - 수직선: 파란 점선(SUB 컷) / 빨간 점선(ROOT 컷)
    """
    try:
        import plotly.graph_objects as go
        from scipy.cluster.hierarchy import dendrogram as scipy_dendrogram

        lm             = hac_meta["linkage_matrix"]
        sub_top_titles = hac_meta["sub_top_titles"]
        sub_to_root    = hac_meta["sub_to_root"]
        unique_subs    = hac_meta["unique_subs"]
        sub_threshold  = hac_meta.get("sub_threshold", 0.65)
        root_threshold = hac_meta["root_threshold"]

        n_subs = len(unique_subs)

        # ROOT 색상 매핑
        root_ids = sorted(set(sub_to_root.values()))
        palette = [
            "#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#59a14f",
            "#edc948", "#b07aa1", "#ff9da7", "#9c755f", "#bab0ac",
            "#6acc65", "#d65f5f", "#ee854a", "#4878d0", "#6dccda",
        ]
        root_color = {rid: palette[i % len(palette)] for i, rid in enumerate(root_ids)}
        CROSS_COLOR = "#cccccc"  # ROOT 경계를 넘는 병합

        # 각 내부 노드에 속한 leaf 집합 계산 → 브랜치가 같은 ROOT 안인지 판단
        node_leaves: dict[int, frozenset] = {i: frozenset([i]) for i in range(n_subs)}
        for row_i, row in enumerate(lm):
            left, right = int(row[0]), int(row[1])
            node_id = n_subs + row_i
            node_leaves[node_id] = node_leaves[left] | node_leaves[right]

        def link_color_func(node_id: int) -> str:
            leaves = node_leaves[node_id]
            roots = {sub_to_root[unique_subs[l]] for l in leaves}
            return root_color[next(iter(roots))] if len(roots) == 1 else CROSS_COLOR

        dend = scipy_dendrogram(
            lm,
            labels=list(range(n_subs)),
            no_plot=True,
            orientation="left",
            link_color_func=link_color_func,
        )

        fig = go.Figure()

        # 브랜치 선 — ROOT별 색상 / ROOT 경계 병합은 회색
        for xs, ys, color in zip(dend["dcoord"], dend["icoord"], dend["color_list"]):
            fig.add_trace(go.Scatter(
                x=xs, y=ys,
                mode="lines",
                line=dict(color=color, width=1.5),
                hoverinfo="skip",
                showlegend=False,
            ))

        # SUB 컷 선 (파란 점선)
        fig.add_vline(
            x=sub_threshold,
            line=dict(color="#4e79a7", width=1.2, dash="dot"),
            annotation_text=f"SUB 컷 ({sub_threshold})",
            annotation_position="top left",
            annotation_font=dict(color="#4e79a7", size=10),
        )

        # ROOT 컷 선 (빨간 점선)
        fig.add_vline(
            x=root_threshold,
            line=dict(color="red", width=1.5, dash="dash"),
            annotation_text=f"ROOT 컷 ({root_threshold})",
            annotation_position="top right",
            annotation_font=dict(color="red", size=10),
        )

        # leaf 점 + 라벨 (ROOT 색상)
        leaf_order = dend["leaves"]
        y_vals = [(i + 0.5) * 10 for i in range(n_subs)]

        for pos, leaf_idx in enumerate(leaf_order):
            s = unique_subs[leaf_idx]
            root_id = sub_to_root[s]
            root_name = root_names.get(root_id, f"이슈 {root_id}")
            title = sub_top_titles.get(leaf_idx, "")
            color = root_color[root_id]
            fig.add_trace(go.Scatter(
                x=[0], y=[y_vals[pos]],
                mode="markers+text",
                marker=dict(color=color, size=7),
                text=[f"  {title[:35]}"],
                textposition="middle right",
                textfont=dict(size=8, color=color),
                hovertemplate=(
                    f"<b>{root_name}</b><br>"
                    f"{title}<br>"
                    f"ROOT id: {root_id}"
                    "<extra></extra>"
                ),
                showlegend=False,
            ))

        # ROOT 범례
        for root_id in root_ids:
            name = root_names.get(root_id, f"이슈 {root_id}")
            fig.add_trace(go.Scatter(
                x=[None], y=[None],
                mode="markers",
                marker=dict(color=root_color[root_id], size=10),
                name=name[:30],
                showlegend=True,
            ))

        fig.update_layout(
            title=f"{country_name} HAC 병합 트리 — 파란선: SUB 컷 / 빨간선: ROOT 컷",
            xaxis_title="병합 거리 (낮을수록 유사)",
            yaxis=dict(showticklabels=False),
            height=max(600, n_subs * 14),
            width=1400,
            plot_bgcolor="white",
            legend=dict(
                title="ROOT 이슈",
                font=dict(size=9),
                x=1.01, y=1,
                xanchor="left",
            ),
            margin=dict(l=320, r=300, t=60, b=40),
        )

        os.makedirs(run_dir, exist_ok=True)
        path = os.path.join(run_dir, f"{country_name}_dendrogram.html")
        fig.write_html(path, include_plotlyjs="cdn")
        logger.info("[hac-vis] 덴드로그램 저장: %s", path)
        return path

    except Exception as e:
        logger.error("[hac-vis] 덴드로그램 생성 실패 (%s): %s", country_name, e)
        return None


def visualize_incremental_only(
    incremental_clusters: list[dict],
    country_name: str,
    run_id: int | None = None,
    run_dir: str | None = None,
    active_issues: list[dict] | None = None,
) -> str | None:
    """
    신규 HAC 없이 지속 이슈에만 기사가 배정된 run용 시각화.
    - incremental_clusters 있음: ROOT 이슈별 새 기사 UMAP 산점도
    - incremental_clusters 없음 + active_issues 있음: 활성 이슈 상태 테이블
    """
    if not incremental_clusters and not active_issues:
        return None
    try:
        folder_name = run_dir or datetime.now().strftime("%Y%m%d_%H%M")
        reports_dir = os.path.join(_REPORTS_BASE, folder_name)
        os.makedirs(reports_dir, exist_ok=True)
        run_label = f"run #{run_id}" if run_id else ""

        # incremental_clusters가 없으면 활성 이슈 상태 테이블만 생성
        if not incremental_clusters:
            rows_html = ""
            for i, iss in enumerate(active_issues or [], 1):
                title = iss.get("title") or "—"
                article_count = iss.get("article_count", 0)
                first_detected = str(iss.get("first_detected_at") or "—")
                rows_html += (
                    f"<tr><td style='color:#888'>{i}</td>"
                    f"<td>{title[:60]}</td>"
                    f"<td style='text-align:center'>{article_count}</td>"
                    f"<td style='color:#888;font-size:12px'>{first_detected[:19]}</td></tr>"
                )
            full_html = f"""<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <title>{country_name} 지속 이슈 현황</title>
  <style>
    body {{ font-family: 'Segoe UI', sans-serif; margin: 0; padding: 24px; background: #f5f5f5; }}
    h1 {{ margin: 0 0 4px; font-size: 22px; color: #111; }}
    .sub {{ margin: 0 0 18px; font-size: 13px; color: #888; }}
    .info-box {{ background: #fff; border: 1px solid #e0e0e0; border-radius: 8px; padding: 18px 24px; margin-bottom: 18px; }}
    .info-box h2 {{ margin: 0 0 8px; font-size: 14px; color: #333; }}
    table {{ width: 100%; border-collapse: collapse; background: #fff; border-radius: 8px; overflow: hidden; border: 1px solid #e0e0e0; }}
    th {{ background: #f0f4ff; color: #333; padding: 10px 14px; text-align: left; font-size: 13px; }}
    td {{ padding: 9px 14px; font-size: 13px; border-top: 1px solid #f0f0f0; }}
    tr:hover td {{ background: #fafafa; }}
  </style>
</head>
<body>
  <h1>📋 {country_name} — 지속 이슈 현황</h1>
  <p class="sub">{run_label} · 이번 run 신규 기사 배정 없음 · 기존 활성 이슈 목록</p>
  <div class="info-box">
    <h2>ℹ️ 이번 run 상태</h2>
    <p style="margin:0;font-size:13px;color:#555">새로 수집된 기사가 있었지만 기존 ROOT 이슈 배정 임계값에 미달하여
    어느 이슈에도 배정되지 않았고, 미배정 기사 수가 10건 미만이어서 신규 HAC도 실행되지 않았습니다.
    아래는 현재 활성 중인 이슈 목록입니다 (7일 이내 감지).</p>
  </div>
  <table>
    <thead><tr><th>#</th><th>이슈 제목</th><th>누적 기사 수</th><th>최초 감지일</th></tr></thead>
    <tbody>{rows_html}</tbody>
  </table>
</body>
</html>"""
            path = os.path.join(reports_dir, f"{country_name}.html")
            with open(path, "w", encoding="utf-8") as f:
                f.write(full_html)
            logger.info("[visualizer] %s 지속 이슈 현황 페이지 저장: %s", country_name, path)
            return path

        all_arts, all_embs, all_topics, topic_titles = [], [], [], {}
        for tid, ic in enumerate(incremental_clusters):
            arts = ic.get("arts", [])
            embs = ic.get("embs")
            if embs is None or len(arts) == 0:
                continue
            topic_titles[tid] = ic.get("title", f"이슈 {tid + 1}")
            for j, art in enumerate(arts):
                all_arts.append(art)
                all_embs.append(embs[j])
                all_topics.append(tid)

        if not all_arts:
            return None

        embs_arr = np.stack(all_embs)
        embs_2d = _compute_2d_umap(embs_arr)

        fig = _build_scatter_fig(
            all_arts, embs_2d, all_topics, topic_titles,
            f"{country_name} — 지속 이슈 기사 배정 현황 (신규 HAC 없음)",
            height=620,
        )
        click_js = """
document.querySelectorAll('.plotly-graph-div').forEach(function(el) {
  el.on('plotly_click', function(data) {
    var url = data.points[0].customdata && data.points[0].customdata[0];
    if (url) window.open(url, '_blank');
  });
});
"""
        chart_html = fig.to_html(full_html=False, post_script=click_js)

        full_html = f"""<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <title>{country_name} 지속 이슈 배정 현황</title>
  <style>
    body {{ font-family: 'Segoe UI', sans-serif; margin: 0; padding: 24px; background: #f5f5f5; }}
    h1 {{ margin: 0 0 4px; font-size: 22px; color: #111; }}
    .sub {{ margin: 0 0 18px; font-size: 13px; color: #888; }}
    .guide {{
      background: #fff; border: 1px solid #e0e0e0; border-radius: 8px;
      padding: 14px 20px; margin-bottom: 18px;
    }}
    .guide h2 {{ margin: 0 0 8px; font-size: 14px; color: #333; }}
    .guide ul {{ margin: 0; padding-left: 18px; color: #555; font-size: 13px; line-height: 1.9; }}
    .chart-box {{ background: #fff; border: 1px solid #e0e0e0; border-radius: 8px; padding: 8px; }}
    .tag {{ display:inline-block; padding:1px 8px; border-radius:4px; font-size:12px; font-weight:bold; margin-right:4px; }}
    .tag-inc {{ background:#d1fae5; color:#065f46; }}
  </style>
</head>
<body>
  <h1>🔄 {country_name} — 지속 이슈 배정 현황</h1>
  <p class="sub">{run_label} · 이번 run에서 신규 HAC 없음 · 기존 이슈에 새 기사 배정만 발생</p>

  <div class="guide">
    <h2>📊 시각화 읽는 법</h2>
    <ul>
      <li><b>각 점</b>은 이번 run에서 기존 ROOT 이슈에 새로 배정된 기사 한 건.</li>
      <li><b>색깔</b> = 배정된 <span class="tag tag-inc">지속 이슈</span>. 거리가 가까울수록 내용이 비슷한 기사.</li>
      <li><b>hover</b> → 제목·출처 확인 / <b>점 클릭</b> → 원문 이동</li>
      <li>덴드로그램은 HAC 클러스터링이 실행될 때만 생성됩니다 (이번 run은 미배정 기사 부족으로 HAC 미실행).</li>
    </ul>
  </div>

  <div class="chart-box">{chart_html}</div>
</body>
</html>"""

        path = os.path.join(reports_dir, f"{country_name}.html")
        with open(path, "w", encoding="utf-8") as f:
            f.write(full_html)
        logger.info("[visualizer] %s 지속 이슈 배정 현황 시각화 저장: %s", country_name, path)
        return path

    except Exception as e:
        logger.error("[visualizer] 지속 이슈 시각화 실패 (%s): %s", country_name, e)
        return None
