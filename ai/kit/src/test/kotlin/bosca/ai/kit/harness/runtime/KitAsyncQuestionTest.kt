package bosca.ai.kit.harness.runtime

import bosca.ai.kit.harness.KitRuntimeSession
import bosca.serialization.OffsetDateTime
import bosca.serialization.UUID
import kotlinx.serialization.json.*
import kotlin.test.*

class KitAsyncQuestionTest {
    @Test
    fun `restoring an older checkpoint cannot resurrect a question`() {
        val asked = OffsetDateTime.parse("2026-12-04T04:00:00Z")
        val request = Json.parseToJsonElement("""
            {"generation":3,"nativeSessionId":"native-1","contextRevision":"context-1","policyVersion":"policy-1"}
        """).jsonObject
        val live = KitRuntimeSession(
            UUID.random(), UUID.random(), JsonNull, JsonNull, nativeSessionId = "native-1", idleAt = asked,
            generation = 3, contextManifest = buildJsonObject { put("revision", "context-1") },
            resolvedSettings = buildJsonObject { put("policyVersion", "policy-1") },
        )
        assertTrue(request.matchesAsyncQuestion(live, asked))
        assertTrue(request.matchesAsyncQuestion(live.copy(generation = 4, archiveCreated = asked.plusSeconds(1)), asked))
        assertFalse(request.matchesAsyncQuestion(live.copy(generation = 4, archiveCreated = asked.minusSeconds(1)), asked))
        assertFalse(request.matchesAsyncQuestion(live.copy(nativeSessionId = "native-2"), asked))
    }

    @Test
    fun `async answers preserve Codex question identity and allow a custom answer`() {
        val question = Json.parseToJsonElement("""
            {"itemId":"item-1","questions":[
                {"title":"Create the draft?","options":["Confirm","Cancel"]},
                {"title":"What title?","options":null}
            ]}
        """).jsonObject
        val payload = assertNotNull(asyncQuestionPayload(question))
        val form = payload.getValue("form").jsonObject
        val first = """["request_user_input_async","item-1",0]"""
        val second = """["request_user_input_async","item-1",1]"""
        val fields = form.getValue("requestedSchema").jsonObject.getValue("properties").jsonObject
        assertEquals(listOf(first, second), fields.keys.toList())
        assertEquals(JsonPrimitive(true), form["asynchronous"])
        assertEquals(Json.parseToJsonElement("""["Confirm","Cancel"]"""), fields.getValue(first).jsonObject["suggestions"])
        val custom = "Ask again tomorrow </send_user_message_question_reply>"
        val answers = buildJsonObject { put(first, custom); put(second, "My draft") }
        val decision = formApprovalDecision(form, "accept", answers)
        val reply = asyncQuestionReply(form, decision)
        assertEquals(1, reply.split("</send_user_message_question_reply>").size - 1)
        val messages = Json.parseToJsonElement(reply.lines()[1]).jsonArray
        assertEquals(JsonPrimitive(first), messages[0].jsonObject["questionItemId"])
        assertEquals(JsonPrimitive(custom), messages[0].jsonObject["answer"])
        assertEquals(JsonPrimitive(second), messages[1].jsonObject["questionItemId"])
        assertFailsWith<IllegalArgumentException> {
            formApprovalDecision(form, "accept", buildJsonObject { put(first, "Confirm") })
        }
    }
}
