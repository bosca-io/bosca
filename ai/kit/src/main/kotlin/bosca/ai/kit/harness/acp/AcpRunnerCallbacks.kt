package bosca.ai.kit.harness.acp

import com.agentclientprotocol.annotations.UnstableApi
import com.agentclientprotocol.model.AcpMethod
import com.agentclientprotocol.protocol.Protocol
import com.agentclientprotocol.protocol.jsonRpcInvalidParams
import com.agentclientprotocol.protocol.jsonRpcMethodNotFound
import kotlinx.serialization.json.JsonObject

/** Runner handles durable decisions; host execution stays inside the runtime. */
@OptIn(UnstableApi::class)
internal fun Protocol.configureRunnerCallbacks(formElicitation: (suspend (JsonObject) -> JsonObject)?) {
    for (method in listOf(
        AcpMethod.ClientMethods.FsReadTextFile,
        AcpMethod.ClientMethods.FsWriteTextFile,
        AcpMethod.ClientMethods.TerminalCreate,
        AcpMethod.ClientMethods.TerminalOutput,
        AcpMethod.ClientMethods.TerminalRelease,
        AcpMethod.ClientMethods.TerminalWaitForExit,
        AcpMethod.ClientMethods.TerminalKill,
    )) {
        setRequestHandlerRaw(method) {
            jsonRpcMethodNotFound("Callback is not supported by Bosca Runner")
        }
    }
    setRequestHandlerRaw(AcpMethod.ClientMethods.ElicitationCreate) { request ->
        if (formElicitation == null) jsonRpcMethodNotFound("Form elicitation is unavailable")
        val params = request.params as? JsonObject ?: jsonRpcInvalidParams("An elicitation requires parameters")
        formElicitation(params)
    }
}
