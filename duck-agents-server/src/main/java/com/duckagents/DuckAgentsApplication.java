package com.duckagents;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Entry point cua Duck Agents Backend (Java 21 + Spring Boot 3).
 *
 * Phan vung package:
 * - config/      : SecurityConfig (JWT), WebSocketConfig, CorsConfig
 * - auth/        : Dang ky, Dang nhap, JWT Token
 * - user/        : Profile, PlayerStats, Global Leaderboard
 * - match/       : Luu lich su tran dau & ket qua vao MySQL
 * - game/engine/ : RoomManager (ConcurrentHashMap), GameRoom, 20Hz GameLoop
 * - game/model/  : DuckState, RoomState, GameSnapshotDTO
 * - game/ai/     : AI dan vit NPC (State Pattern)
 * - game/combat/ : Kiem tra ban trung & Anti-Cheat (Strategy Pattern)
 * - game/ws/     : GameWebSocketHandler (/ws/game)
 * - common/      : GlobalExceptionHandler, ApiResponse
 */
@SpringBootApplication
public class DuckAgentsApplication {
    public static void main(String[] args) {
        SpringApplication.run(DuckAgentsApplication.class, args);
    }
}
