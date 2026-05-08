package zigubon.backend.domain.issue.dto.response;

public record CountryCatalogResponse(
  String countryCode,
  String iso2,
  String name,
  String nameEn
) {}
