const FLAG_CACHE_SECONDS = 60 * 60 * 24 * 30;
const FLAG_STALE_SECONDS = 60 * 60 * 24 * 7;

type RouteContext = {
  params: Promise<{
    countryCode: string;
  }>;
};

export const revalidate = 2592000;

export async function GET(request: Request, context: RouteContext) {
  const { countryCode } = await context.params;
  const normalizedCountryCode = countryCode.replace(/\.png$/i, "").toLowerCase();
  const isIconSize = new URL(request.url).searchParams.get("size") === "icon";
  const flagPath = isIconSize
    ? `64x48/${normalizedCountryCode}.png`
    : `w640/${normalizedCountryCode}.png`;

  if (!/^[a-z]{2}$/.test(normalizedCountryCode)) {
    return new Response(null, {
      status: 400,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  }

  const flagResponse = await fetch(`https://flagcdn.com/${flagPath}`, {
    next: { revalidate: FLAG_CACHE_SECONDS },
  });

  if (!flagResponse.ok) {
    return new Response(null, {
      status: flagResponse.status,
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=300",
      },
    });
  }

  return new Response(flagResponse.body, {
    headers: {
      "Cache-Control": `public, max-age=86400, s-maxage=${FLAG_CACHE_SECONDS}, stale-while-revalidate=${FLAG_STALE_SECONDS}`,
      "Content-Type": flagResponse.headers.get("Content-Type") ?? "image/png",
    },
  });
}
