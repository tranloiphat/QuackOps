-- =============================================================================
-- Duck Agents — MySQL 8.0 Database Schema (Cold Persistent Storage)
-- Luu y: Toa do vit cap nhat 20 lan/giay luu trong RAM (hoac Redis),
-- chi luu ket qua tran dau xuong MySQL khi ket thuc tran.
-- =============================================================================

CREATE DATABASE IF NOT EXISTS duck_agents
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE duck_agents;

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
    id CHAR(36) PRIMARY KEY,
    username VARCHAR(32) NOT NULL UNIQUE,
    email VARCHAR(120) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    equipped_skin_code VARCHAR(40) NOT NULL DEFAULT 'classic_yellow',
    bread_crumbs_balance INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_users_crumbs CHECK (bread_crumbs_balance >= 0)
) ENGINE=InnoDB;

-- 2. Player Aggregated Stats (1-1 voi users)
CREATE TABLE IF NOT EXISTS player_stats (
    user_id CHAR(36) PRIMARY KEY,
    games_played INT NOT NULL DEFAULT 0,
    wins INT NOT NULL DEFAULT 0,
    total_kills INT NOT NULL DEFAULT 0,
    npc_mistakes INT NOT NULL DEFAULT 0,
    elo_rating INT NOT NULL DEFAULT 1000,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_stats_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Composite Index cho truy van Top 100 Leaderboard nhanh O(log N)
CREATE INDEX idx_player_stats_leaderboard
    ON player_stats (elo_rating DESC, wins DESC, total_kills DESC);

-- 3. Maps
CREATE TABLE IF NOT EXISTS maps (
    code VARCHAR(40) PRIMARY KEY,
    name VARCHAR(80) NOT NULL,
    max_players INT NOT NULL DEFAULT 6,
    npc_duck_count INT NOT NULL DEFAULT 14,
    layout_config JSON NOT NULL
) ENGINE=InnoDB;

-- 4. Matches
CREATE TABLE IF NOT EXISTS matches (
    id CHAR(36) PRIMARY KEY,
    room_code VARCHAR(12) NOT NULL,
    map_code VARCHAR(40) NOT NULL,
    status ENUM('WAITING', 'IN_PROGRESS', 'FINISHED', 'ABORTED') NOT NULL DEFAULT 'WAITING',
    winner_user_id CHAR(36) NULL,
    duration_seconds INT NOT NULL DEFAULT 0,
    started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ended_at TIMESTAMP NULL,
    CONSTRAINT fk_matches_map FOREIGN KEY (map_code) REFERENCES maps(code),
    CONSTRAINT fk_matches_winner FOREIGN KEY (winner_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE INDEX idx_matches_ended_at ON matches (ended_at DESC);

-- 5. Match Participants (Bang trung gian giua matches va users/bots)
CREATE TABLE IF NOT EXISTS match_participants (
    id CHAR(36) PRIMARY KEY,
    match_id CHAR(36) NOT NULL,
    user_id CHAR(36) NULL,
    display_name VARCHAR(40) NOT NULL,
    is_bot BOOLEAN NOT NULL DEFAULT FALSE,
    kills INT NOT NULL DEFAULT 0,
    npc_kills_penalty INT NOT NULL DEFAULT 0,
    survival_seconds INT NOT NULL DEFAULT 0,
    score_earned INT NOT NULL DEFAULT 0,
    placement INT NOT NULL,
    CONSTRAINT fk_part_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
    CONSTRAINT fk_part_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE INDEX idx_match_participants_user_id ON match_participants (user_id);
CREATE INDEX idx_match_participants_match_id ON match_participants (match_id);

-- 6. Cosmetics Catalog
CREATE TABLE IF NOT EXISTS cosmetics (
    code VARCHAR(40) PRIMARY KEY,
    name VARCHAR(80) NOT NULL,
    category ENUM('SKIN', 'GLASSES', 'HAT', 'WEAPON_SKIN') NOT NULL,
    price_crumbs INT NOT NULL DEFAULT 0
) ENGINE=InnoDB;

-- 7. User Unlocked Cosmetics
CREATE TABLE IF NOT EXISTS user_cosmetics (
    user_id CHAR(36) NOT NULL,
    cosmetic_code VARCHAR(40) NOT NULL,
    unlocked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, cosmetic_code),
    CONSTRAINT fk_uc_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_uc_cosmetic FOREIGN KEY (cosmetic_code) REFERENCES cosmetics(code) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =============================================================================
-- Seed Initial Data
-- =============================================================================

INSERT IGNORE INTO maps (code, name, max_players, npc_duck_count, layout_config)
VALUES
    ('swamp_pond', 'Ao Sen Dam Lay', 6, 14, JSON_OBJECT('pondRadius', 21, 'dockCount', 2, 'lilyPadCount', 20, 'reedClusters', 18)),
    ('misty_marsh', 'Dam Lay Suong Mu', 8, 18, JSON_OBJECT('pondRadius', 28, 'dockCount', 3, 'lilyPadCount', 24, 'reedClusters', 24));

INSERT IGNORE INTO cosmetics (code, name, category, price_crumbs)
VALUES
    ('classic_yellow', 'Classic Yellow Duck', 'SKIN', 0),
    ('golden_agent', 'Golden Agent Duck', 'SKIN', 500),
    ('mallard_spy', 'Mallard Forest Spy', 'SKIN', 300),
    ('black_shades', 'Agent Black Shades', 'GLASSES', 0),
    ('gold_shades', 'Golden Aviator Shades', 'GLASSES', 400),
    ('lily_hat', 'Lily Pad Hat', 'HAT', 250);
