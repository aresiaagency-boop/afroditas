#!/usr/bin/env python3
"""Genera n8n/workflows/*.json. Edita aquí y vuelve a ejecutar: `python3 scripts/build-n8n-workflows.py`.

Los workflows solo usan nodos nativos y una credencial «JWT Auth» de n8n:
ningún secreto viaja en el JSON que se versiona en GitHub.
"""
import json, pathlib, uuid

OUT = pathlib.Path(__file__).resolve().parent.parent / "n8n" / "workflows"
CRED = {"jwtAuth": {"id": "afroditasWebhookJwt", "name": "AFRODITAS · firma de webhooks"}}
NS = uuid.UUID("6f1d3c1e-0000-4000-8000-afd0d17a5000")


def node(wf, name, type_, version, pos, params, **extra):
    return {"parameters": params, "id": str(uuid.uuid5(NS, f"{wf}:{name}")), "name": name,
            "type": f"n8n-nodes-base.{type_}", "typeVersion": version, "position": pos, **extra}


def cond(left, op, right="", single=False):
    operator = {"type": op[0], "operation": op[1]}
    if single:
        operator["singleValue"] = True
    return {"id": str(uuid.uuid5(NS, left + op[1] + str(right))), "leftValue": left, "rightValue": right, "operator": operator}


def conditions(*items, combinator="and"):
    return {"options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict", "version": 2},
            "conditions": list(items), "combinator": combinator}


def link(connections, src, dst, output=0):
    outs = connections.setdefault(src, {"main": []})["main"]
    while len(outs) <= output:
        outs.append([])
    outs[output].append({"node": dst, "type": "main", "index": 0})


def workflow(id_, name, nodes, connections):
    return {"id": id_, "name": name, "nodes": nodes, "connections": connections, "active": False,
            "settings": {"executionOrder": "v1", "saveDataSuccessExecution": "none", "saveManualExecutions": False},
            "pinData": {}, "meta": {"templateCredsSetupCompleted": False}, "tags": []}


# ── 1 · Enrutador de eventos (AFRODITAS → n8n) ───────────────────────────────
W = "router"
LANES = [
    ("Seguridad", ["SECURITY_ALERT", "MODERATION_CASE_CREATED"]),
    ("Contenido", ["MEDIA_GENERATION_REQUESTED", "MEDIA_GENERATION_COMPLETED", "CONTENT_REVIEW_REQUIRED", "CONTENT_APPROVED", "AUTHORIZED_SOCIAL_PUBLICATION"]),
    ("Cuenta", ["ACCOUNT_CREATED", "ACCOUNT_VERIFIED", "SUBSCRIPTION_CHANGED"]),
    ("Datos personales", ["DATA_EXPORT_REQUESTED", "DATA_DELETION_REQUESTED"]),
    ("Salud", ["INTEGRATION_HEALTH_CHECK"]),
]
IDEMPOTENCY = """// Idempotencia: recuerda 24 h los ids de evento ya recibidos y marca los repetidos.
// Los datos estáticos solo se guardan en ejecuciones de producción (workflow activo).
const store = $getWorkflowStaticData('global');
store.seen = store.seen ?? {};
const now = Date.now();
for (const [id, at] of Object.entries(store.seen)) {
  if (now - at > 24 * 60 * 60 * 1000) delete store.seen[id];
}
const event = $input.first().json.body;
const duplicate = Boolean(store.seen[event.id]);
if (!duplicate) store.seen[event.id] = now;
// Solo sigue el sobre del evento: ni cabeceras ni token.
return [{ json: { duplicate, event } }];"""

nodes = [
    node(W, "Evento de AFRODITAS", "webhook", 2, [0, 0],
         {"httpMethod": "POST", "path": "afroditas-events", "authentication": "jwtAuth", "responseMode": "responseNode", "options": {"rawBody": True}},
         webhookId="afroditas-events", credentials=CRED),
    node(W, "Huella del cuerpo", "crypto", 1, [220, 0],
         {"action": "hash", "type": "SHA256", "binaryData": True, "binaryPropertyName": "data", "dataPropertyName": "bodySha256", "encoding": "hex"}),
    node(W, "¿Cuerpo íntegro?", "if", 2, [440, 0],
         {"conditions": conditions(cond("={{ $json.bodySha256 }}", ("string", "equals"), "={{ $json.jwtPayload.bsha }}"),
                                   cond("={{ $json.body.id }}", ("string", "equals"), "={{ $json.jwtPayload.jti }}")), "options": {}}),
    node(W, "Idempotencia", "code", 2, [660, -100], {"jsCode": IDEMPOTENCY}),
    node(W, "Responder 200", "respondToWebhook", 1.1, [880, -100],
         {"respondWith": "json", "responseBody": "={{ { ok: true, duplicate: $json.duplicate } }}", "options": {"responseCode": 200}}),
    node(W, "Responder 401", "respondToWebhook", 1.1, [660, 120],
         {"respondWith": "json", "responseBody": "={{ { ok: false, error: 'El cuerpo no coincide con el token' } }}", "options": {"responseCode": 401}}),
    node(W, "¿Es nuevo?", "if", 2, [1100, -100],
         {"conditions": conditions(cond("={{ $json.duplicate }}", ("boolean", "false"), single=True)), "options": {}}),
    node(W, "Carril", "switch", 3, [1320, -100],
         {"rules": {"values": [{"conditions": conditions(cond("={{ %s.includes($json.event.type) }}" % json.dumps(types), ("boolean", "true"), single=True)),
                                "renameOutput": True, "outputKey": lane} for lane, types in LANES]},
          "options": {"fallbackOutput": "extra"}}),
]
conn = {}
link(conn, "Evento de AFRODITAS", "Huella del cuerpo")
link(conn, "Huella del cuerpo", "¿Cuerpo íntegro?")
link(conn, "¿Cuerpo íntegro?", "Idempotencia", 0)
link(conn, "¿Cuerpo íntegro?", "Responder 401", 1)
link(conn, "Idempotencia", "Responder 200")
link(conn, "Responder 200", "¿Es nuevo?")
link(conn, "¿Es nuevo?", "Carril", 0)
for i, (lane, _) in enumerate(LANES + [("Tipo desconocido", [])]):
    name = f"Conectar aquí · {lane}"
    nodes.append(node(W, name, "noOp", 1, [1560, -340 + i * 120], {}))
    link(conn, "Carril", name, i)
router = workflow("afrEventsRouterV1", "AFRODITAS · Enrutador de eventos · v1", nodes, conn)

# ── 2 · Salud de integraciones (n8n → AFRODITAS) ─────────────────────────────
W = "health"
PREPARE = """// Construye el evento y su texto exacto: la app comprueba la huella de ESTE texto.
const health = $input.first().json;
const appUrl = $('Configuración').first().json.appUrl.replace(/\\/$/, '');
const envelope = {
  id: `n8n-health-${$execution.id}-${Date.now()}`,
  type: 'INTEGRATION_HEALTH_CHECK',
  version: 1,
  payload: {
    status: String(health.status ?? 'unreachable'),
    database: String(health.database ?? 'unknown'),
    simulation: Boolean(health.simulation),
  },
};
return [{ json: { appUrl, eventId: envelope.id, raw: JSON.stringify(envelope), healthy: health.status === 'ok' } }];"""

nodes = [
    node(W, "Cada hora", "scheduleTrigger", 1.2, [0, 0], {"rule": {"interval": [{"field": "hours"}]}}),
    node(W, "Configuración", "set", 3.4, [220, 0],
         {"assignments": {"assignments": [{"id": str(uuid.uuid5(NS, "appUrl")), "name": "appUrl", "value": "https://CAMBIA-ESTO.vercel.app", "type": "string"}]}, "options": {}}),
    node(W, "Consultar salud", "httpRequest", 4.2, [440, 0],
         {"url": "={{ $json.appUrl.replace(/\\/$/, '') }}/api/health", "options": {"timeout": 10000}}, onError="continueRegularOutput"),
    node(W, "Preparar evento", "code", 2, [660, 0], {"jsCode": PREPARE}),
    node(W, "Huella del cuerpo", "crypto", 1, [880, 0],
         {"action": "hash", "type": "SHA256", "value": "={{ $json.raw }}", "dataPropertyName": "bodySha256", "encoding": "hex"}),
    node(W, "Firmar token", "jwt", 1, [1100, 0],
         {"operation": "sign", "useJson": True,
          "claimsJson": "={{ JSON.stringify({ bsha: $json.bodySha256, jti: $json.eventId, iss: 'n8n', exp: Math.floor(Date.now() / 1000) + 120 }) }}",
          "options": {}}, credentials=CRED),
    node(W, "Registrar en AFRODITAS", "httpRequest", 4.2, [1320, 0],
         {"method": "POST", "url": "={{ $('Preparar evento').item.json.appUrl }}/api/events/n8n",
          "sendHeaders": True, "headerParameters": {"parameters": [{"name": "Authorization", "value": "=Bearer {{ $json.token }}"}]},
          "sendBody": True, "contentType": "raw", "rawContentType": "application/json", "body": "={{ $('Preparar evento').item.json.raw }}",
          "options": {"timeout": 10000}}, onError="continueRegularOutput"),
    node(W, "¿App sana?", "if", 2, [1540, 0],
         {"conditions": conditions(cond("={{ $('Preparar evento').item.json.healthy }}", ("boolean", "true"), single=True)), "options": {}}),
    node(W, "Todo en orden", "noOp", 1, [1760, -100], {}),
    node(W, "Conectar aquí · Aviso al equipo", "noOp", 1, [1760, 100], {}),
]
conn = {}
chain = ["Cada hora", "Configuración", "Consultar salud", "Preparar evento", "Huella del cuerpo", "Firmar token", "Registrar en AFRODITAS", "¿App sana?"]
for a, b in zip(chain, chain[1:]):
    link(conn, a, b)
link(conn, "¿App sana?", "Todo en orden", 0)
link(conn, "¿App sana?", "Conectar aquí · Aviso al equipo", 1)
health = workflow("afrHealthCheckV1", "AFRODITAS · Salud de integraciones · v1", nodes, conn)

OUT.mkdir(parents=True, exist_ok=True)
for file, wf in (("afroditas-events-router.v1.json", router), ("afroditas-health-check.v1.json", health)):
    (OUT / file).write_text(json.dumps(wf, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{file}: {len(wf['nodes'])} nodos")
