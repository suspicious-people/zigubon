package zigubon.backend.domain.auth.controller;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.stereotype.Controller;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.view.RedirectView;
import org.springframework.http.HttpStatus;
import zigubon.backend.domain.auth.security.AuthCookieService;

@Controller
@RequestMapping("/api/auth/social")
public class SocialAuthController {

  private final AuthCookieService authCookieService;

  public SocialAuthController(AuthCookieService authCookieService) {
    this.authCookieService = authCookieService;
  }

  @GetMapping("/{provider}/start")
  public RedirectView startSocialLogin(
    @PathVariable("provider") String provider,
    @RequestParam(value = "mode", required = false) String mode,
    HttpServletResponse response
  ) {
    if (
      !"google".equalsIgnoreCase(provider) &&
      !"kakao".equalsIgnoreCase(provider) &&
      !"naver".equalsIgnoreCase(provider)
    ) {
      throw new ResponseStatusException(
        HttpStatus.NOT_FOUND,
        "Unsupported social provider."
      );
    }

    if ("link".equalsIgnoreCase(mode)) {
      authCookieService.writeSocialLinkModeCookie(response);
    } else {
      authCookieService.clearSocialLinkModeCookie(response);
    }

    return new RedirectView(
      "/api/oauth2/authorization/" + provider.toLowerCase()
    );
  }
}
