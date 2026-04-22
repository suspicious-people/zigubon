def build_cluster_hierarchy(clusters: list[dict[str, str]]) -> dict[str, list[str]]:
    return {"root": [cluster["id"] for cluster in clusters]}
