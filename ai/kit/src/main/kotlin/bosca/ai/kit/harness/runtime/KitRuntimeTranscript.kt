package bosca.ai.kit.harness.runtime

import bosca.ai.chat.model.ChatHistoryMessage
import bosca.ai.kit.harness.KitHarnessTurnEvent
import bosca.ai.kit.harness.KitHarnessTurnStatus
import bosca.ai.kit.harness.KitRuntimeSession
import bosca.ai.kit.harness.KitRuntimeTurn
import bosca.ai.kit.harness.acp.CodexAcpToolContent
import com.agentclientprotocol.model.ContentBlock
import com.agentclientprotocol.model.SessionUpdate
import com.agentclientprotocol.model.ToolCallContent
import kotlinx.serialization.json.*

/** One stable display row per turn. Raw tool arguments, hidden reasoning and credentials are not display fields. */
internal class KitRuntimeTranscript(
    private val session: KitRuntimeSession,
    private val turn: KitRuntimeTurn,
    private val json: Json,
) {
    private val text = StringBuilder()
    private val tools = linkedMapOf<String, JsonObject>()
    private val mcpCalls = mutableSetOf<String>()
    private val content = mutableListOf<JsonElement>()
    private var plan = JsonArray(emptyList())
    private var revision = 0L
    private var lastFlush = Long.MIN_VALUE
    private var dirty = false

    val responseText: String get() = text.toString()

    fun accept(update: SessionUpdate) {
        when (update) {
            is SessionUpdate.AgentMessageChunk -> when (val block = update.content) {
                is ContentBlock.Text -> {
                    if (block.text.isEmpty()) return
                    text.append(block.text)
                }
                else -> content.add(json.encodeToJsonElement(ContentBlock.serializer(), block))
            }
            is SessionUpdate.ToolCall, is SessionUpdate.ToolCallUpdate -> {
                val value = json.encodeToJsonElement(SessionUpdate.serializer(), update).jsonObject
                val id = value.getValue("toolCallId").jsonPrimitive.content
                val previous = tools[id].orEmpty()
                val fields = value.filter { (key, value) -> key in setOf("toolCallId", "title", "kind", "status", "content", "locations") && value != JsonNull }.toMutableMap()
                if (CodexAcpToolContent.isMcpCall(value["rawInput"])) mcpCalls.add(id)
                if (id in mcpCalls) {
                    val blocks = CodexAcpToolContent.extract(value["rawOutput"])
                    if (blocks != null || fields["content"] is JsonArray) {
                        val native = (fields["content"] as? JsonArray).orEmpty()
                        val earlier = (previous["content"] as? JsonArray).orEmpty()
                        fields["content"] = JsonArray((earlier + native + blocks.orEmpty().map {
                            json.encodeToJsonElement(ToolCallContent.serializer(), it)
                        }).distinct())
                    }
                }
                tools[id] = JsonObject(previous + fields)
            }
            is SessionUpdate.PlanUpdate -> plan = json.encodeToJsonElement(SessionUpdate.serializer(), update).jsonObject.getValue("entries").jsonArray
            else -> return
        }
        revision++
        dirty = true
    }

    fun snapshot(status: KitHarnessTurnStatus = KitHarnessTurnStatus.STREAMING, force: Boolean = false): ChatHistoryMessage? {
        val now = System.nanoTime()
        if (!force && (!dirty || lastFlush != Long.MIN_VALUE && now - lastFlush < 250_000_000)) return null
        lastFlush = now
        dirty = false
        revision++
        return ChatHistoryMessage(id = turn.id, sessionId = session.sessionId, author = "kit",
            event = json.encodeToJsonElement(KitHarnessTurnEvent.serializer(), KitHarnessTurnEvent(
                turnId = turn.id.toString(), generation = session.generation, epoch = session.epoch, revision = revision,
                status = status, text = if (status == KitHarnessTurnStatus.STREAMING) text.toString() else "", plan = plan,
                tools = tools.values.toList(), content = content.toList())))
    }
}
