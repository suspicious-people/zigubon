package zigubon.backend.domain.auth.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.stereotype.Controller;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.view.RedirectView;
import org.springframework.http.HttpStatus;

@Controller
@RequestMapping("/api/auth/social")
public class SocialAuthController {

  @GetMapping("/{provider}/start")
  public RedirectView startSocialLogin(@PathVariable("provider") String provider) {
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
    return new RedirectView(
      "/api/oauth2/authorization/" + provider.toLowerCase()
    );
  }
}
