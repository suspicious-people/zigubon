package zigubon.backend.domain.ai.dto.response;

import java.util.List;

public record AiTextEmbeddingBatchResponse(
  List<List<Double>> embeddings,
  String model,
  Integer dimension
) {}
