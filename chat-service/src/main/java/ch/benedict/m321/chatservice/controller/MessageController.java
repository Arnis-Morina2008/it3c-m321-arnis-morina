package ch.benedict.m321.chatservice.controller;

import ch.benedict.m321.chatservice.dto.AcceptedResponse;
import ch.benedict.m321.chatservice.dto.ChatMessage;
import ch.benedict.m321.chatservice.dto.SendMessageRequest;
import ch.benedict.m321.chatservice.repository.MessageHistoryRepository;
import ch.benedict.m321.chatservice.service.MessageService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Die interne REST-Schnittstelle des chat-service.
 *
 * Erreichbar ist sie nur aus dem Docker-Netz — das web-gateway und der
 * load-generator rufen sie auf. Deshalb prüft dieser Dienst kein Token:
 * das hat das Gateway bereits getan.
 */
@RestController
@RequiredArgsConstructor
public class MessageController {

    private final MessageService messageService;

    private final MessageHistoryRepository messageHistoryRepository;

    /**
     * Nimmt eine Nachricht entgegen.
     *
     * Antwort ist 202 und nicht 201, weil die Nachricht angenommen, aber
     * noch nirgends gespeichert ist. Der Statuscode sagt genau das aus,
     * was das System tut.
     */
    @PostMapping("/messages")
    public ResponseEntity<AcceptedResponse> send(@Valid @RequestBody SendMessageRequest request) {
        AcceptedResponse response = messageService.accept(request);
        return ResponseEntity.accepted().body(response);
    }

    /**
     * Liefert den Verlauf eines Raums: die neusten 50 Nachrichten, älteste
     * zuerst (docs/spec-chat-oberflaeche.md 3).
     *
     * Die Oberfläche braucht ihn beim Öffnen eines Raums und nach jeder
     * Neuverbindung, denn der Nachhol-Puffer ist nach einem Neustart leer.
     * Fehlt roomId oder ist sie keine UUID, antwortet Spring selbst mit 400.
     */
    @GetMapping("/messages")
    public List<ChatMessage> history(@RequestParam UUID roomId) {
        return messageHistoryRepository.findLatestMessages(roomId);
    }
}
