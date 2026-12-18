package ch.benedict.m321.chatservice.controller;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Was passiert, wenn PostgreSQL nicht da ist?
 *
 * Der Dienst muss trotzdem starten, denn Senden und Live-Stream brauchen
 * keine Datenbank. Auf Port 1 lauscht nie jemand, darum schlägt jede
 * Verbindung zur Datenbank fehl.
 */
@SpringBootTest(properties = "spring.datasource.url=jdbc:postgresql://localhost:1/chat")
@AutoConfigureMockMvc
class MessageHistoryWithoutDatabaseTest {

    @Autowired
    private MockMvc mockMvc;

    /**
     * Der Verlauf antwortet mit 503 statt 500, und zwar schnell: Ohne
     * connection-timeout müsste die Oberfläche 30 s auf eine Antwort warten.
     */
    @Test
    @Timeout(5)
    void answersWithServiceUnavailable() throws Exception {
        mockMvc.perform(get("/messages").param("roomId", "3f2b1c4e-0000-0000-0000-000000000001"))
                .andExpect(status().isServiceUnavailable());
    }
}
