from app.clustering.cluster_builder import build_issue_clusters
from app.clustering.hierarchy_builder import build_cluster_hierarchy


def run() -> dict[str, list[str]]:
    clusters = build_issue_clusters()
    return build_cluster_hierarchy(clusters)


if __name__ == "__main__":
    print(run())
