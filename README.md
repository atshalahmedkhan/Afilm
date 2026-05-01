<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Afim – AI Memory</title>
<link href="https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=Syne:wght@400;700;800&display=swap" rel="stylesheet">
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --bg: #0a0a0f; --surface: #111118; --border: #1e1e2e;
    --accent: #7c6aff; --accent2: #ff6a9e; --accent3: #6affcc;
    --text: #e8e8f0; --muted: #6b6b8a;
    --mono: 'Space Mono', monospace; --sans: 'Syne', sans-serif;
  }
  html { scroll-behavior: smooth; }
  body { background: var(--bg); color: var(--text); font-family: var(--sans); min-height: 100vh; overflow-x: hidden; }
  #hero-canvas { position: absolute; top: 0; left: 0; width: 100%; height: 520px; z-index: 0; }
  .hero { position: relative; height: 520px; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; z-index: 1; padding: 0 24px; }
  .badge { display: inline-flex; align-items: center; gap: 8px; background: rgba(124,106,255,0.12); border: 1px solid rgba(124,106,255,0.35); border-radius: 100px; padding: 6px 16px; font-family: var(--mono); font-size: 11px; color: var(--accent); letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 28px; backdrop-filter: blur(8px); }
  .badge::before { content: ''; width: 6px; height: 6px; background: var(--accent3); border-radius: 50%; animation: pulse 2s ease infinite; }
  h1 { font-family: var(--sans); font-weight: 800; font-size: clamp(52px, 9vw, 88px); line-height: 0.93; letter-spacing: -0.03em; text-shadow: 0 0 80px rgba(124,106,255,0.3); }
  h1 .accent { color: var(--accent); } h1 .dim { color: var(--muted); }
  .tagline { margin-top: 20px; font-size: 17px; color: var(--muted); line-height: 1.6; max-width: 480px; }
  .hero-actions { display: flex; gap: 12px; margin-top: 32px; flex-wrap: wrap; justify-content: center; }
  .btn { display: inline-flex; align-items: center; gap: 8px; padding: 11px 22px; border-radius: 8px; font-family: var(--mono); font-size: 12px; font-weight: 700; text-decoration: none; cursor: pointer; border: none; transition: all 0.2s ease; letter-spacing: 0.02em; }
  .btn-primary { background: var(--accent); color: #fff; }
  .btn-primary:hover { background: #9380ff; transform: translateY(-2px); }
  .btn-secondary { background: rgba(255,255,255,0.04); color: var(--text); border: 1px solid var(--border); backdrop-filter: blur(8px); }
  .btn-secondary:hover { border-color: var(--accent); color: var(--accent); transform: translateY(-2px); }
  .container { max-width: 860px; margin: 0 auto; padding: 0 24px; }
  .grid-bg { position: fixed; inset: 0; background-image: linear-gradient(rgba(124,106,255,0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(124,106,255,0.025) 1px, transparent 1px); background-size: 40px 40px; pointer-events: none; z-index: 0; }
  .stats { display: flex; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; margin: 48px 0; }
  .stat { flex: 1; padding: 24px; text-align: center; border-right: 1px solid var(--border); background: var(--surface); }
  .stat:last-child { border-right: none; }
  .stat-num { font-family: var(--mono); font-size: 26px; font-weight: 700; color: var(--accent); }
  .stat-label { font-size: 11px; color: var(--muted); margin-top: 4px; text-transform: uppercase; letter-spacing: 0.08em; }
  section { padding: 56px 0; border-bottom: 1px solid var(--border); }
  .section-label { font-family: var(--mono); font-size: 11px; color: var(--accent); text-transform: uppercase; letter-spacing: 0.12em; margin-bottom: 12px; }
  h2 { font-size: 30px; font-weight: 800; letter-spacing: -0.02em; margin-bottom: 14px; }
  p { color: var(--muted); line-height: 1.7; font-size: 15px; }
  .features { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; margin-top: 32px; }
  .feature-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 22px; transition: border-color 0.2s, transform 0.2s; }
  .feature-card:hover { border-color: var(--accent); transform: translateY(-3px); }
  .feature-icon { font-size: 22px; margin-bottom: 10px; }
  .feature-title { font-size: 14px; font-weight: 700; margin-bottom: 7px; }
  .feature-desc { font-size: 12px; color: var(--muted); line-height: 1.6; }
  .roadmap { margin-top: 32px; }
  .roadmap-item { display: flex; gap: 18px; padding: 18px 0; border-bottom: 1px solid var(--border); align-items: flex-start; }
  .roadmap-item:last-child { border-bottom: none; }
  .roadmap-dot { width: 10px; height: 10px; border-radius: 50%; margin-top: 5px; flex-shrink: 0; }
  .dot-done { background: var(--accent3); }
  .dot-active { background: var(--accent); animation: pulse 2s ease infinite; }
  .dot-soon { background: transparent; border: 1px solid var(--muted); }
  .roadmap-title { font-size: 14px; font-weight: 700; margin-bottom: 3px; }
  .roadmap-desc { font-size: 12px; color: var(--muted); }
  .tag { display: inline-block; padding: 2px 7px; border-radius: 4px; font-family: var(--mono); font-size: 9px; text-transform: uppercase; letter-spacing: 0.06em; margin-left: 7px; vertical-align: middle; }
  .tag-done { background: rgba(106,255,204,0.1); color: var(--accent3); }
  .tag-wip { background: rgba(124,106,255,0.1); color: var(--accent); }
  .tag-soon { background: rgba(255,106,158,0.1); color: var(--accent2); }
  .code-block { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 20px; margin-top: 20px; font-family: var(--mono); font-size: 12px; line-height: 1.9; overflow-x: auto; }
  .code-block .comment { color: var(--muted); }
  .code-block .cmd { color: var(--accent3); }
  .code-block .str { color: var(--accent2); }
  .stack-grid { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 20px; }
  .stack-pill { background: var(--surface); border: 1px solid var(--border); border-radius: 6px; padding: 7px 14px; font-family: var(--mono); font-size: 11px; color: var(--text); }
  .contact-card { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 32px; margin-top: 28px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 20px; }
  .contact-name { font-size: 18px; font-weight: 800; }
  .contact-sub { font-size: 13px; color: var(--muted); margin-top: 4px; }
  .contact-links { display: flex; gap: 10px; flex-wrap: wrap; }
  .contact-link { display: inline-flex; align-items: center; gap: 7px; padding: 9px 16px; border-radius: 8px; font-family: var(--mono); font-size: 11px; text-decoration: none; border: 1px solid var(--border); color: var(--text); transition: all 0.2s; background: rgba(255,255,255,0.02); }
  .contact-link:hover { border-color: var(--accent); color: var(--accent); }
  .contact-link.email { background: rgba(124,106,255,0.08); border-color: rgba(124,106,255,0.3); color: var(--accent); }
  .footer { padding: 36px 0; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
  .footer-left { font-family: var(--mono); font-size: 11px; color: var(--muted); }
  .footer-links { display: flex; gap: 18px; }
  .footer-links a { font-family: var(--mono); font-size: 11px; color: var(--muted); text-decoration: none; transition: color 0.2s; }
  .footer-links a:hover { color: var(--accent); }
  @keyframes pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.4; transform: scale(0.8); } }
</style>
</head>
<body>
<div class="grid-bg"></div>
<div style="position:relative;">
  <canvas id="hero-canvas"></canvas>
  <div class="hero">
    <div class="badge">Chrome Extension · Open Source · Building in Public</div>
    <h1><span class="dim">afim</span><br><span class="accent">AI Memory</span></h1>
    <p class="tagline">Save and recall your AI coding conversations across Claude and ChatGPT. The memory layer your AI tools are missing.</p>
    <div class="hero-actions">
      <a href="#" class="btn btn-primary">⬇ Install Extension</a>
      <a href="#" class="btn btn-secondary">★ Star on GitHub</a>
      <a href="https://x.com/AtshalA62982" class="btn btn-secondary">𝕏 @AtshalA62982</a>
    </div>
  </div>
</div>
<div class="container">
  <div class="stats">
    <div class="stat"><div class="stat-num">55</div><div class="stat-label">Impressions</div></div>
    <div class="stat"><div class="stat-num">4</div><div class="stat-label">Active Users</div></div>
    <div class="stat"><div class="stat-num">7%</div><div class="stat-label">Conversion</div></div>
    <div class="stat"><div class="stat-num">W1</div><div class="stat-label">Week Live</div></div>
  </div>
  <section>
    <div class="section-label">// what is afim</div>
    <h2>Your AI chats have no memory.<br>We fix that.</h2>
    <p>Every time you start a new session on Claude or ChatGPT, you start from scratch. Afim captures, summarizes, and retrieves your past coding conversations — so your AI assistant actually remembers what you've been working on.</p>
    <p style="margin-top:12px;">Built by an F-1 student at UB. Shipping in public. Fueled by feedback.</p>
    <div class="features">
      <div class="feature-card"><div class="feature-icon">🧠</div><div class="feature-title">Smart Summaries</div><div class="feature-desc">Auto-summarizes your AI conversations into searchable memory blocks.</div></div>
      <div class="feature-card"><div class="feature-icon">⚡</div><div class="feature-title">Instant Recall</div><div class="feature-desc">RAG-powered retrieval injects relevant past context into new sessions.</div></div>
      <div class="feature-card"><div class="feature-icon">🔒</div><div class="feature-title">Local First</div><div class="feature-desc">Everything stored in your browser. No server, no data leaving your machine.</div></div>
      <div class="feature-card"><div class="feature-icon">🌐</div><div class="feature-title">Cross Platform</div><div class="feature-desc">Works on both Claude and ChatGPT. One memory layer for all your AI tools.</div></div>
    </div>
  </section>
  <section>
    <div class="section-label">// tech stack</div>
    <h2>Built on serious infrastructure.</h2>
    <p>The extension is the data flywheel feeding a fine-tuned open source model for bug detection.</p>
    <div class="stack-grid">
      <div class="stack-pill">🧩 Chrome Extension MV3</div>
      <div class="stack-pill">🗄️ IndexedDB (local)</div>
      <div class="stack-pill">🔍 RAG / Embeddings</div>
      <div class="stack-pill">🤖 Qwen2.5-Coder</div>
      <div class="stack-pill">⚙️ Fine-tuning on H100</div>
      <div class="stack-pill">🐍 Python / HuggingFace</div>
      <div class="stack-pill">🔓 Open Source</div>
    </div>
    <div class="code-block">
      <span class="comment"># Bug-specialized LLM trained on real dev conversations</span><br>
      <span class="cmd">model</span> = <span class="str">"Qwen2.5-Coder-7B"</span><br>
      <span class="cmd">method</span> = <span class="str">"SFT → DPO fine-tune"</span><br>
      <span class="cmd">data</span> = <span class="str">"GitHub Issues + PRs + real user chats from extension"</span><br>
      <span class="cmd">hardware</span> = <span class="str">"H100"</span><br>
      <span class="cmd">goal</span> = <span class="str">"beat baseline on bug detection benchmarks"</span>
    </div>
  </section>
  <section>
    <div class="section-label">// roadmap</div>
    <h2>Where we're headed.</h2>
    <p>Shipping fast, listening to users, building the moat.</p>
    <div class="roadmap">
      <div class="roadmap-item"><div class="roadmap-dot dot-done"></div><div><div class="roadmap-title">Chrome Extension v1 <span class="tag tag-done">Shipped</span></div><div class="roadmap-desc">Save and recall AI coding chat summaries on Claude and ChatGPT.</div></div></div>
      <div class="roadmap-item"><div class="roadmap-dot dot-active"></div><div><div class="roadmap-title">RAG Implementation <span class="tag tag-wip">In Progress</span></div><div class="roadmap-desc">Local embeddings + vector search to inject relevant past context automatically.</div></div></div>
      <div class="roadmap-item"><div class="roadmap-dot dot-soon"></div><div><div class="roadmap-title">Dataset Collection Pipeline <span class="tag tag-soon">Next</span></div><div class="roadmap-desc">GitHub Issues + PR pairs, Stack Overflow bugs, user-consented chat exports.</div></div></div>
      <div class="roadmap-item"><div class="roadmap-dot dot-soon"></div><div><div class="roadmap-title">Qwen2.5-Coder Fine-tune v1 <span class="tag tag-soon">Q3 2026</span></div><div class="roadmap-desc">First bug-specialized model. SFT on curated dataset, eval against baseline.</div></div></div>
      <div class="roadmap-item"><div class="roadmap-dot dot-soon"></div><div><div class="roadmap-title">Afim Model API + VS Code Extension <span class="tag tag-soon">Q4 2026</span></div><div class="roadmap-desc">Ship the model as an API. Native IDE integration. Compete with Cursor.</div></div></div>
    </div>
  </section>
  <section>
    <div class="section-label">// contact</div>
    <h2>Let's talk.</h2>
    <p>Week 1. 4 users. Building in public. Install it, break it, tell me what's wrong.</p>
    <div class="contact-card">
      <div class="contact-left">
        <div class="contact-name">Atshal Ahmed</div>
        <div class="contact-sub">F-1 Founder · SUNY Buffalo · Building Afim</div>
      </div>
      <div class="contact-links">
        <a href="mailto:atshalah@buffalo.edu" class="contact-link email">✉ atshalah@buffalo.edu</a>
        <a href="https://x.com/AtshalA62982" class="contact-link">𝕏 @AtshalA62982</a>
        <a href="#" class="contact-link">🐛 Open Issue</a>
      </div>
    </div>
  </section>
  <div class="footer">
    <div class="footer-left">afim · SUNY Buffalo · F-1 founder · building in public</div>
    <div class="footer-links">
      <a href="https://x.com/AtshalA62982">Twitter</a>
      <a href="#">GitHub</a>
      <a href="#">Chrome Store</a>
    </div>
  </div>
</div>
<script>
const canvas = document.getElementById('hero-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(canvas.parentElement.offsetWidth, 520);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, canvas.parentElement.offsetWidth / 520, 0.1, 1000);
camera.position.z = 28;
const nodeCount = 60;
const nodes = [];
const nodeGeo = new THREE.SphereGeometry(0.18, 8, 8);
for (let i = 0; i < nodeCount; i++) {
  const color = [0x7c6aff, 0xff6a9e, 0x6affcc][Math.floor(Math.random() * 3)];
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: Math.random() * 0.6 + 0.2 });
  const mesh = new THREE.Mesh(nodeGeo, mat);
  mesh.position.set((Math.random() - 0.5) * 50, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 20);
  mesh.userData = { vx: (Math.random() - 0.5) * 0.012, vy: (Math.random() - 0.5) * 0.008, vz: (Math.random() - 0.5) * 0.006, pulseSpeed: Math.random() * 0.02 + 0.01, pulseOffset: Math.random() * Math.PI * 2 };
  scene.add(mesh); nodes.push(mesh);
}
const lineGroup = new THREE.Group();
scene.add(lineGroup);
function updateLines() {
  while (lineGroup.children.length) lineGroup.remove(lineGroup.children[0]);
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dist = nodes[i].position.distanceTo(nodes[j].position);
      if (dist < 9) {
        const geo = new THREE.BufferGeometry().setFromPoints([nodes[i].position.clone(), nodes[j].position.clone()]);
        const mat = new THREE.LineBasicMaterial({ color: 0x7c6aff, transparent: true, opacity: (1 - dist / 9) * 0.12 });
        lineGroup.add(new THREE.Line(geo, mat));
      }
    }
  }
}
const orb = new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 32), new THREE.MeshBasicMaterial({ color: 0x7c6aff, transparent: true, opacity: 0.12, wireframe: true }));
scene.add(orb);
const orbCore = new THREE.Mesh(new THREE.SphereGeometry(1.5, 32, 32), new THREE.MeshBasicMaterial({ color: 0x7c6aff, transparent: true, opacity: 0.06 }));
scene.add(orbCore);
const ring = new THREE.Mesh(new THREE.TorusGeometry(3, 0.04, 8, 80), new THREE.MeshBasicMaterial({ color: 0x6affcc, transparent: true, opacity: 0.3 }));
ring.rotation.x = Math.PI / 2.5; scene.add(ring);
const ring2 = new THREE.Mesh(new THREE.TorusGeometry(4, 0.02, 8, 80), new THREE.MeshBasicMaterial({ color: 0xff6a9e, transparent: true, opacity: 0.18 }));
ring2.rotation.x = Math.PI / 4; ring2.rotation.y = Math.PI / 6; scene.add(ring2);
let t = 0, lineTimer = 0;
function animate() {
  requestAnimationFrame(animate); t += 0.008; lineTimer++;
  orb.rotation.y = t * 0.3; orb.rotation.x = t * 0.15;
  ring.rotation.z = t * 0.2; ring2.rotation.y = t * 0.15;
  const pulse = 1 + Math.sin(t * 1.5) * 0.04;
  orb.scale.setScalar(pulse); orbCore.scale.setScalar(pulse * 0.95);
  nodes.forEach(node => {
    const d = node.userData;
    node.position.x += d.vx; node.position.y += d.vy; node.position.z += d.vz;
    if (Math.abs(node.position.x) > 25) d.vx *= -1;
    if (Math.abs(node.position.y) > 15) d.vy *= -1;
    if (Math.abs(node.position.z) > 10) d.vz *= -1;
    const s = 1 + Math.sin(t * d.pulseSpeed * 60 + d.pulseOffset) * 0.3;
    node.scale.setScalar(s);
  });
  if (lineTimer % 3 === 0) updateLines();
  camera.position.x = Math.sin(t * 0.1) * 1.5;
  camera.position.y = Math.cos(t * 0.07) * 0.8;
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
}
animate();
window.addEventListener('resize', () => {
  const w = canvas.parentElement.offsetWidth;
  renderer.setSize(w, 520);
  camera.aspect = w / 520;
  camera.updateProjectionMatrix();
});
</script>
</body>
</html>
