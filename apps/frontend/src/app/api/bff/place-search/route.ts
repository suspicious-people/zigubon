import { NextRequest, NextResponse } from "next/server";

type GooglePlace = {
  id?: string;
  types?: string[];
  displayName?: {
    text?: string;
  };
  formattedAddress?: string;
  location?: {
    latitude?: number;
    longitude?: number;
  };
};

type GooglePlacesResponse = {
  places?: GooglePlace[];
};

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim();
  if (!query) {
    return NextResponse.json(
      { message: "검색어(q)가 필요합니다." },
      { status: 400 },
    );
  }

  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        message:
          "서버 환경변수 GOOGLE_MAPS_API_KEY가 설정되지 않았습니다.",
      },
      { status: 500 },
    );
  }

  try {
    const response = await fetch(
      "https://places.googleapis.com/v1/places:searchText",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask":
            "places.id,places.types,places.displayName,places.formattedAddress,places.location",
        },
        body: JSON.stringify({
          textQuery: query,
          languageCode: "ko",
          maxResultCount: 8,
        }),
        cache: "no-store",
      },
    );

    if (!response.ok) {
      const detail = await response.text();
      return NextResponse.json(
        {
          message: "Google Places API 호출에 실패했습니다.",
          detail,
        },
        { status: response.status },
      );
    }

    const payload = (await response.json()) as GooglePlacesResponse;
    const results = (payload.places ?? [])
      .map((place) => {
        const lat = place.location?.latitude;
        const lng = place.location?.longitude;
        if (typeof lat !== "number" || typeof lng !== "number") return null;

        return {
          id: place.id ?? `${lat},${lng}`,
          name: place.displayName?.text ?? "이름 없음",
          address: place.formattedAddress ?? "주소 정보 없음",
          lat,
          lng,
          primaryType: place.types?.[0],
        };
      })
      .filter((place): place is NonNullable<typeof place> => place !== null);

    return NextResponse.json({ results });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "알 수 없는 오류가 발생했습니다.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
