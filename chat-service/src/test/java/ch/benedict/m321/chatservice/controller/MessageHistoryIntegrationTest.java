package ch.benedict.m321.chatservice.controller;

import ch.benedict.m321.chatservice.repository.MessageHistoryRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.containers.RabbitMQContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.MountableFile;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Prüft GET /messages gegen ein echtes PostgreSQL mit dem Schema des Stacks.
 *
 * Die Oberfläche verlässt sich auf drei Zusagen: nur der eigene Raum,
 * höchstens die neusten 50, älteste zuerst.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class MessageHistoryIntegrationTest {

    /** Das Schema des Stacks, relativ zum Modulordner chat-service/. */
    private static final MountableFile SCHEMA_FILE = MountableFile.forHostPath("../postgres/init.sql");

    private static final UUID ROOM_A = UUID.fromString("aaaaaaaa-0000-0000-0000-000000000001");

    private static final UUID ROOM_B = UUID.fromString("bbbbbbbb-0000-0000-0000-000000000001");

    /** Zeitpunkt der ersten Nachricht. Jede weitere ist eine Sekunde jünger. */
    private static final Instant FIRST_SENT_AT = Instant.parse("2026-12-18T10:00:00.123456Z");

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withCopyFileToContainer(SCHEMA_FILE, "/docker-entrypoint-initdb.d/init.sql");

    @Container
    @ServiceConnection
    static RabbitMQContainer rabbitMq = new RabbitMQContainer("rabbitmq:3.13-management");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    /** Jeder Test beginnt mit einer leeren Tabelle. */
    @BeforeEach
    void clearMessageTable() {
        jdbcTemplate.execute("DELETE FROM message");
    }

    /** Nachrichten eines anderen Raums dürfen nie im Verlauf auftauchen, und die Felder stimmen. */
    @Test
    void returnsOnlyMessagesOfTheRequestedRoom() throws Exception {
        insertMessage(ROOM_A, 1);
        insertMessage(ROOM_B, 2);

        mockMvc.perform(get("/messages").param("roomId", ROOM_A.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").exists())
                .andExpect(jsonPath("$[0].roomId").value(ROOM_A.toString()))
                .andExpect(jsonPath("$[0].senderId").value("anna-id"))
                .andExpect(jsonPath("$[0].senderName").value("Anna"))
                .andExpect(jsonPath("$[0].content").value("Nachricht 1"))
                .andExpect(jsonPath("$[0].sentAt").value("2026-12-18T10:00:01.123456Z"));
    }

    /**
     * Von 60 Nachrichten kommen genau die neusten 50 (11 bis 60), älteste
     * zuerst. Ein vergessenes DESC oder ein vergessenes Umdrehen fällt hier auf.
     */
    @Test
    void returnsLatestFiftyMessagesOldestFirst() throws Exception {
        for (int i = 1; i <= 60; i++) {
            insertMessage(ROOM_A, i);
        }

        mockMvc.perform(get("/messages").param("roomId", ROOM_A.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(MessageHistoryRepository.HISTORY_SIZE)))
                .andExpect(jsonPath("$[0].content").value("Nachricht 11"))
                .andExpect(jsonPath("$[1].content").value("Nachricht 12"))
                .andExpect(jsonPath("$[49].content").value("Nachricht 60"));
    }

    /** Ein leerer Raum ist kein Fehler, sondern eine leere Liste. */
    @Test
    void returnsEmptyListForRoomWithoutMessages() throws Exception {
        mockMvc.perform(get("/messages").param("roomId", ROOM_A.toString()))
                .andExpect(status().isOk())
                .andExpect(content().json("[]"));
    }

    /** Ohne roomId weiss der Dienst nicht, welchen Raum er lesen soll: 400. */
    @Test
    void rejectsMissingRoomId() throws Exception {
        mockMvc.perform(get("/messages"))
                .andExpect(status().isBadRequest());
    }

    /** Eine roomId, die keine UUID ist, kann es nicht geben: 400. */
    @Test
    void rejectsInvalidRoomId() throws Exception {
        mockMvc.perform(get("/messages").param("roomId", "general"))
                .andExpect(status().isBadRequest());
    }

    /**
     * Legt eine Nachricht direkt in die Tabelle, so wie es der batch-writer
     * tut. number bestimmt Text und Zeitpunkt.
     */
    private void insertMessage(UUID roomId, int number) {
        Instant sentAt = FIRST_SENT_AT.plusSeconds(number);
        Timestamp sentTimestamp = Timestamp.from(sentAt);
        jdbcTemplate.update(
                "INSERT INTO message (id, room_id, sender_id, sender_name, content, sent_at) VALUES (?, ?, ?, ?, ?, ?)",
                UUID.randomUUID(), roomId, "anna-id", "Anna", "Nachricht " + number, sentTimestamp);
    }
}
