package bosca.ai.kit.harness.runtime

import com.agentclientprotocol.annotations.UnstableApi
import com.agentclientprotocol.model.ElicitationPropertySchema
import com.agentclientprotocol.model.ElicitationSchema
import com.agentclientprotocol.model.MultiSelectItems
import com.agentclientprotocol.model.StringFormat
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.*
import java.net.URI
import java.time.LocalDate
import java.time.OffsetDateTime

private val formJson = Json { ignoreUnknownKeys = true }
private val emailAddress = Regex("[^@\\s]+@[^@\\s]+")

/** Stores the harness's question and schema alongside the same operation binding used for tool approvals. */
@OptIn(UnstableApi::class)
internal fun formApprovalPayload(params: JsonObject): JsonObject? {
    if (params["mode"] != JsonPrimitive("form")) return null
    val message = params["message"] as? JsonPrimitive ?: return null
    if (!message.isString || message.content.isBlank()) return null
    val schema = params["requestedSchema"] as? JsonObject ?: return null
    val fields = schema["properties"] as? JsonObject ?: return null
    if (fields.values.any { field ->
            val property = field as? JsonObject ?: return@any true
            val codex = ((property["_meta"] as? JsonObject)?.get("codex") as? JsonObject)
            codex?.get("isSecret") == JsonPrimitive(true) || property["pattern"]?.let { it != JsonNull } == true
        }) return null
    val parsed = try {
        formJson.decodeFromJsonElement(ElicitationSchema.serializer(), schema)
    } catch (_: SerializationException) {
        return null
    } catch (_: IllegalArgumentException) {
        return null
    }
    if (!parsed.properties.keys.containsAll(parsed.required.orEmpty())) return null
    return buildJsonObject {
        putJsonObject("form") {
            put("message", message)
            put("requestedSchema", schema)
        }
        putJsonArray("permissions") {
            add(formOption("accept", if (fields.isEmpty()) "Confirm" else "Submit", "allow_once"))
            add(formOption("decline", "Decline", "reject_once"))
            add(formOption("cancel", "Cancel", "reject_once"))
        }
        put("operationDigest", requireNotNull((params["_meta"] as? JsonObject)?.get("boscaOperationDigest")))
    }
}

internal fun formOption(id: String, label: String, kind: String) = buildJsonObject {
    put("optionId", id)
    put("name", label)
    put("kind", kind)
}

/** Validates the submitted values against the stored schema before recording them as a decision. */
@OptIn(UnstableApi::class)
internal fun formApprovalDecision(form: JsonObject, optionId: String, answers: JsonElement?): String {
    if (optionId != "accept") {
        require(answers == null) { "Only submission takes form answers" }
        return if (optionId == "decline") "decline" else "cancelled"
    }
    val schema = formJson.decodeFromJsonElement(ElicitationSchema.serializer(), form.getValue("requestedSchema"))
    val values = requireNotNull((answers ?: JsonObject(emptyMap())) as? JsonObject) { "Form answers must be an object" }
    require(values.keys.containsAll(schema.required.orEmpty())) { "Complete all required fields" }
    for ((name, value) in values) {
        val field = schema.properties[name] ?: throw IllegalArgumentException("Unknown form field: $name")
        require(field.accepts(value)) { "Invalid answer for form field: $name" }
    }
    return values.toString()
}

/** Builds the same response for a live callback and recovery of its journaled request. */
internal fun formApprovalResponse(decision: String) = buildJsonObject {
    when (decision) {
        "decline" -> put("action", "decline")
        "cancelled" -> put("action", "cancel")
        else -> {
            put("action", "accept")
            put("content", Json.parseToJsonElement(decision))
        }
    }
}

@OptIn(UnstableApi::class)
private fun ElicitationPropertySchema.accepts(value: JsonElement): Boolean {
    val scalar = value as? JsonPrimitive
    return when (this) {
        is ElicitationPropertySchema.StringProperty -> scalar?.takeIf { it.isString }?.content?.let { text ->
            val length = text.codePointCount(0, text.length)
            length >= (minLength ?: 0) && length <= (maxLength ?: Int.MAX_VALUE) &&
                enumValues?.contains(text) != false && oneOf?.any { it.value == text } != false && text.matches(format)
        } == true
        is ElicitationPropertySchema.BooleanProperty -> scalar?.isString == false && scalar.booleanOrNull != null
        is ElicitationPropertySchema.IntegerProperty -> scalar?.takeUnless { it.isString }?.longOrNull?.let {
            it >= (minimum ?: Long.MIN_VALUE) && it <= (maximum ?: Long.MAX_VALUE)
        } == true
        is ElicitationPropertySchema.NumberProperty -> scalar?.takeUnless { it.isString }?.doubleOrNull?.let {
            it.isFinite() && it >= (minimum ?: Double.NEGATIVE_INFINITY) && it <= (maximum ?: Double.POSITIVE_INFINITY)
        } == true
        is ElicitationPropertySchema.ArrayProperty -> {
            val elements = value as? JsonArray ?: return false
            val allowed = when (val options = items) {
                is MultiSelectItems.Untitled -> options.items.values
                is MultiSelectItems.Titled -> options.items.options.map { it.value }
            }.map(::JsonPrimitive)
            elements.size.toLong() in (minItems ?: 0L)..(maxItems ?: Long.MAX_VALUE) &&
                elements.toSet().size == elements.size && allowed.containsAll(elements)
        }
    }
}

@OptIn(UnstableApi::class)
private fun String.matches(format: StringFormat?): Boolean = when (format) {
    null -> true
    StringFormat.EMAIL -> emailAddress.matches(this)
    StringFormat.URI -> runCatching { URI(this).isAbsolute }.getOrDefault(false)
    StringFormat.DATE -> runCatching { LocalDate.parse(this) }.isSuccess
    StringFormat.DATE_TIME -> runCatching { OffsetDateTime.parse(this) }.isSuccess
}
