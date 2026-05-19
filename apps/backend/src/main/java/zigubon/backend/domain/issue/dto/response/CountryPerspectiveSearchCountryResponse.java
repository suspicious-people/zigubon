package zigubon.backend.domain.issue.dto.response;

public record CountryPerspectiveSearchCountryResponse(
  String countryCode,
  String iso2,
  String name,
  String nameEn,
  String searchLang,
  String braveCountryCode
) {}
