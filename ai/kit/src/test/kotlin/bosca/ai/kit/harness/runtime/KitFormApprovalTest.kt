package bosca.ai.kit.harness.runtime

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNotNull
import kotlin.test.assertNull

class KitFormApprovalTest {
    @Test
    fun `accepts typed answers and rejects values outside the original form`() {
        val request = json("""
            {"mode":"form","message":"Add these references?",
             "requestedSchema":{"type":"object","required":["decision","preserve"],"properties":{
                "decision":{"type":"string","oneOf":[{"const":"yes","title":"Confirm","description":"Save the draft"}]},
                "preserve":{"type":"boolean"},
                "references":{"type":"array","minItems":1,"items":{"anyOf":[{"const":"james","title":"James 1:5"}]}},
                "count":{"type":"integer","minimum":1,"maximum":5},
                "date":{"type":"string","format":"date"}
             }},
             "_meta":{"boscaOperationDigest":"original"}}
        """)
        val payload = assertNotNull(formApprovalPayload(request))
        val form = payload.getValue("form").jsonObject
        assertEquals(request["requestedSchema"], form["requestedSchema"], "Keep the question and choice descriptions")
        val valid = json("""{"decision":"yes","preserve":false,"references":["james"],"count":2,"date":"2026-12-03"}""")
        assertEquals(json("""{"action":"accept","content":$valid}"""), formApprovalResponse(formApprovalDecision(form, "accept", valid)))
        assertEquals(json("""{"action":"decline"}"""), formApprovalResponse(formApprovalDecision(form, "decline", null)))
        assertEquals(json("""{"action":"cancel"}"""), formApprovalResponse(formApprovalDecision(form, "cancel", null)))
        for (invalid in listOf(
            """{"decision":"yes"}""",
            """{"decision":"unexpected","preserve":false}""",
            """{"decision":"yes","preserve":"false"}""",
            """{"decision":"yes","preserve":false,"references":[]}""",
            """{"decision":"yes","preserve":false,"references":["unknown"]}""",
            """{"decision":"yes","preserve":false,"references":["james","james"]}""",
            """{"decision":"yes","preserve":false,"count":6}""",
            """{"decision":"yes","preserve":false,"date":"2026-02-30"}""",
            """{"decision":"yes","preserve":false,"other":true}""",
        )) assertFailsWith<IllegalArgumentException> { formApprovalDecision(form, "accept", json(invalid)) }
    }

    @Test
    fun `supports empty confirmation forms and suppresses secret fields`() {
        val form = assertNotNull(formApprovalPayload(json("""
            {"mode":"form","message":"Proceed?","requestedSchema":{"type":"object","properties":{}},
                "_meta":{"boscaOperationDigest":"original"}}
        """))).getValue("form").jsonObject
        assertEquals(json("""{"action":"accept","content":{}}"""), formApprovalResponse(formApprovalDecision(form, "accept", null)))
        assertNull(formApprovalPayload(json("""
            {"mode":"form","message":"Provide access","requestedSchema":{"type":"object","properties":{
                "secret":{"type":"string","_meta":{"codex":{"isSecret":true}}}
            }},"_meta":{"boscaOperationDigest":"original"}}
        """)))
        assertNull(formApprovalPayload(json("""{"mode":"url","message":"Sign in"}""")))
    }

    private fun json(value: String): JsonObject = Json.parseToJsonElement(value).jsonObject
}
