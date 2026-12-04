package bosca.ai.kit.harness.runtime

import bosca.ai.kit.harness.KitRuntimeSession
import bosca.ai.kit.harness.KitRuntimeSessionState
import bosca.serialization.OffsetDateTime
import kotlinx.serialization.json.*

/** Maps a Codex question notification to the form displayed in Studio. */
internal fun asyncQuestionPayload(question: JsonObject): JsonObject? {
    val itemId = (question["itemId"] as? JsonPrimitive)?.takeIf { it.isString }?.content ?: return null
    val questions = question["questions"] as? JsonArray ?: return null
    if (itemId.isBlank() || questions.isEmpty()) return null
    val properties = buildMap {
        questions.forEachIndexed { index, value ->
            val field = value as? JsonObject ?: return null
            val title = (field["title"] as? JsonPrimitive)?.takeIf { it.isString }?.content ?: return null
            if (title.isBlank()) return null
            val id = buildJsonArray { add("request_user_input_async"); add(itemId); add(index) }.toString()
            if (id.encodeToByteArray().size > 512) return null
            put(id, buildJsonObject {
                put("type", "string")
                put("title", title)
                put("minLength", 1)
                val suggestions = (field["options"] as? JsonArray)?.filterIsInstance<JsonPrimitive>()
                    ?.filter { it.isString && it.content.isNotBlank() }?.distinct().orEmpty()
                if (suggestions.isNotEmpty()) put("suggestions", JsonArray(suggestions))
            })
        }
    }
    return buildJsonObject {
        put("codexQuestionItemId", itemId)
        putJsonObject("form") {
            put("message", "")
            put("asynchronous", true)
            putJsonObject("requestedSchema") {
                put("type", "object")
                put("properties", JsonObject(properties))
                put("required", JsonArray(properties.keys.map(::JsonPrimitive)))
            }
        }
        putJsonArray("permissions") {
            add(formOption("accept", "Submit", "allow_once"))
            add(formOption("cancel", "Dismiss", "reject_once"))
        }
    }
}

/** Encodes user input with Codex's question IDs. Studio's chat history stores the plain answers. */
internal fun asyncQuestionReply(form: JsonObject, decision: String): String {
    val fields = form.getValue("requestedSchema").jsonObject.getValue("properties").jsonObject
    val answers = Json.parseToJsonElement(decision).jsonObject
    val replies = buildJsonArray {
        for ((id, value) in answers) add(buildJsonObject {
            put("answer", value)
            val title = fields.getValue(id).jsonObject.getValue("title").jsonPrimitive.content
            put("question", title.replace('\n', ' ').replace('\r', ' '))
            put("questionItemId", id)
        })
    }.toString().replace("<", "\\u003c")
    return "<send_user_message_question_reply>\n$replies\n</send_user_message_question_reply>"
}

internal fun JsonObject.matchesAsyncQuestion(session: KitRuntimeSession, askedAt: OffsetDateTime?): Boolean =
    session.state != KitRuntimeSessionState.FAILED && session.contextReset == null && session.nativeSessionId != null &&
        (this["generation"] == JsonPrimitive(session.generation) || askedAt != null && session.archiveCreated?.isAfter(askedAt) == true) &&
        this["nativeSessionId"] == JsonPrimitive(session.nativeSessionId) &&
        this["contextRevision"] == (session.contextManifest as? JsonObject)?.get("revision") &&
        this["policyVersion"] == (session.resolvedSettings as? JsonObject)?.get("policyVersion")
