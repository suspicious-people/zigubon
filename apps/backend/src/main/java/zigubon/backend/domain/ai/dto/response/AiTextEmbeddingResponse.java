package zigubon.backend.domain.ai.dto.response;

import java.util.List;

public record AiTextEmbeddingResponse(
  List<Double> embedding,
  String model,
  Integer dimension
) {}
