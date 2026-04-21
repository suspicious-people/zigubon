package zigubon.backend.domain.ping.controller;

import zigubon.backend.domain.ping.dto.response.AiPingResponse;
import zigubon.backend.domain.ping.dto.response.PingResponse;
import zigubon.backend.domain.ping.service.PingService;
import zigubon.backend.global.dto.ApiResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class PingController {

    private final PingService pingService;

    public PingController(PingService pingService) {
        this.pingService = pingService;
    }

    @GetMapping("/ping")
    public ApiResponse<PingResponse> ping() {
        return ApiResponse.success(pingService.ping());
    }

    @GetMapping("/ping/ai")
    public ApiResponse<AiPingResponse> pingAi() {
        return ApiResponse.success(pingService.pingAi());
    }
}
