export type CountryDetail = {
  countryCode: string;
  name: string;
  issueCount: number;
};

export type ActiveCountry = {
  countryCode: string;
  iso2: string;
  name: string;
  nameEn: string;
};

export type CountryPerspectiveSearchCountry = ActiveCountry & {
  searchLang: string;
  braveCountryCode: string | null;
};
