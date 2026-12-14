import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("el reto finalizado se retira de la navegación, el aviso, las búsquedas y las altas", async () => {
  const chrome = await read("../app/components/SiteChrome.tsx");
  const shell = await read("../app/components/PublicShell.tsx");
  const sitemap = await read("../app/sitemap.ts");
  assert.doesNotMatch(chrome + shell + sitemap, /reto-neurofitness|NeurofitnessPopup/);
  for (const path of ["page.tsx","ranking/page.tsx"]) {
    assert.match(await read("../app/reto-neurofitness/" + path), /redirect\("\/eventos"\)/);
  }
  assert.match(await read("../app/api/neurofitness/start/route.ts"), /status: 410/);
  assert.match(await read("../app/api/neurofitness/leaderboard/route.ts"), /status: 410/);
  assert.match(await read("../app/admin/reto-neurofitness/page.tsx"), /requireAdminRole/);
});

test("el reto explica cada etapa y no repite métricas inválidas", async () => {
  const challenge = await read("../app/components/NeurofitnessChallenge.tsx");
  const completeRoute = await read("../app/api/neurofitness/complete/route.ts");
  assert.match(challenge, /"briefing"/);
  assert.match(challenge, /Entendido, comenzar/);
  assert.match(challenge, /errorAction === "complete"/);
  assert.match(challenge, /"Reiniciar reto"/);
  assert.match(completeRoute, /\.int\(\)\.min\(0\)\.max\(5000\)/);
  assert.doesNotMatch(completeRoute, /\.min\(80\)\.max\(5000\)/);
});

test("el anuncio se configura para aparecer en cada recarga", async () => {
  const repository = await read("../db/repository.ts");
  const settings = await read("../app/components/NeurofitnessSettings.tsx");
  const popup = await read("../app/components/NeurofitnessPopup.tsx");
  assert.match(repository, /neurofitnessPopupFrequency: "always"/);
  assert.match(settings, /En cada recarga/);
  assert.match(popup, /dismissedThisLoadRef/);
});

test("el resultado crea o reutiliza una cuenta real y activa el entrenamiento de regalo", async () => {
  const challenge = await read("../app/components/NeurofitnessChallenge.tsx");
  const claim = await read("../app/api/neurofitness/claim/route.ts");
  const repository = await read("../db/repository.ts");
  const dashboard = await read("../app/components/CustomerDashboard.tsx");
  assert.match(challenge, /CREA TU CUENTA GRATUITA/);
  assert.match(challenge, /name="email"/);
  assert.match(challenge, /name="password"/);
  assert.match(challenge, /acceptedTerms/);
  assert.match(challenge, /acceptedPrivacy/);
  assert.match(challenge, /Crear mi cuenta y ver resultado/);
  assert.match(claim, /createCustomer/);
  assert.match(claim, /authenticateCustomer/);
  assert.match(claim, /setCustomerEntitlement/);
  assert.match(claim, /customerSessionCookie/);
  assert.match(repository, /neurofitnessRewardTrainingId: "training-neurofitness-gift"/);
  assert.match(repository, /Entrenamiento Neurofitness · 5 minutos/);
  assert.match(dashboard, /Regalo del Reto Neurofitness/);
});

test("el entrenamiento de regalo solo se abre dentro de Mi cuenta", async () => {
  const page = await read("../app/mi-cuenta/entrenamiento-neurofitness/page.tsx");
  const training = await read("../app/components/NeurofitnessGiftTraining.tsx");
  assert.match(page, /getCustomerSession/);
  assert.match(page, /getCustomerEntitlements/);
  assert.match(page, /training-neurofitness-gift/);
  assert.match(training, /TOTAL_SECONDS = 5 \* 60/);
  assert.match(training, /Foco/);
  assert.match(training, /Control/);
  assert.match(training, /Memoria/);
  assert.match(training, /Flexibilidad/);
});
