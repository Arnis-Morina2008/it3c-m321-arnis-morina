package ch.benedict.m321.chatservice.repository;

import ch.benedict.m321.chatservice.dto.ChatMessage;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

/**
 * Liest den Verlauf eines Raums aus der Datenbank (docs/spec-chat-oberflaeche.md 3.2).
 *
 * Nur lesen: Geschrieben wird ausschliesslich im batch-writer. Darum gibt es
 * hier ein SELECT und sonst nichts.
 */
@Repository
@RequiredArgsConstructor
public class MessageHistoryRepository {

    /** So viele Nachrichten zeigt ein Raum beim Öffnen (PLANUNG.md 3.7). */
    public static final int HISTORY_SIZE = 50;

    /**
     * DESC und LIMIT zusammen ergeben die NEUSTEN 50. Mit ASC bekäme man die
     * ältesten 50 eines Raums, also den Anfang des Gesprächs statt das Ende.
     * Der Index idx_message_room_sent ist genau so sortiert.
     */
    private static final String SELECT_LATEST_SQL = """
            SELECT id, room_id, sender_id, sender_name, content, sent_at
            FROM message
            WHERE room_id = ?
            ORDER BY sent_at DESC
            LIMIT ?
            """;

    private final JdbcTemplate jdbcTemplate;

    /**
     * Die neusten Nachrichten eines Raums, älteste zuerst.
     *
     * Die Datenbank liefert die neuste zuerst. Ein Chat wird aber von oben
     * nach unten gelesen, darum wird die Liste hier umgedreht.
     */
    public List<ChatMessage> findLatestMessages(UUID roomId) {
        List<ChatMessage> messages = jdbcTemplate.query(SELECT_LATEST_SQL, this::mapRow, roomId, HISTORY_SIZE);
        Collections.reverse(messages);
        return messages;
    }

    /**
     * Macht aus einer Tabellenzeile eine ChatMessage. JdbcTemplate ruft diese
     * Methode einmal pro Zeile auf.
     *
     * Es ist derselbe Record wie beim Senden. So sieht eine Nachricht im
     * Verlauf genau gleich aus, wie wenn sie live ankommt.
     */
    private ChatMessage mapRow(ResultSet resultSet, int rowNumber) throws SQLException {
        UUID id = resultSet.getObject("id", UUID.class);
        UUID roomId = resultSet.getObject("room_id", UUID.class);
        String senderId = resultSet.getString("sender_id");
        String senderName = resultSet.getString("sender_name");
        String content = resultSet.getString("content");
        Timestamp sentTimestamp = resultSet.getTimestamp("sent_at");
        Instant sentAt = sentTimestamp.toInstant();
        return new ChatMessage(id, roomId, senderId, senderName, content, sentAt);
    }
}
