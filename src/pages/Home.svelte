<script lang="ts">
  import { MODELS, MODEL_IDS } from '../lib/models';
</script>

<div class="home">
  <section class="hero">
    <img src={`${import.meta.env.BASE_URL}iceberg.png`} alt="ICEBERG logo" />
    <div>
      <h1>Build and explore random graphs – right in your browser.</h1>
      <p class="muted">
        Generate geometric random graph models with high-performance C++ generators compiled to WebAssembly,
        inspect them in 2D/3D, compare structural properties across whole data sets and export everything.
        Nothing leaves your machine.
      </p>
      <a class="cta" href="#/workspace">Open workspace →</a>
    </div>
  </section>

  <section class="cards">
    {#each MODEL_IDS as id (id)}
      <a class="card panel" href={`#/workspace/${id}`}>
        <span class="badge">{id}</span>
        <h3>{MODELS[id].name}</h3>
        <p class="muted">{MODELS[id].description}</p>
      </a>
    {/each}
    <a class="card panel" href="#/workspace/IMPORT">
      <span class="badge">IMPORT</span>
      <h3>Your own graph</h3>
      <p class="muted">Load an edge list (SNAP, KONECT, MatrixMarket, CSV) and get a 2D/3D layout computed with WEmbed.</p>
    </a>
  </section>

  <section class="features">
    <div>
      <h4>Data sets &amp; parameter sweeps</h4>
      <p class="muted">Group graphs into data sets, generate whole series by sweeping one parameter, repeat with fresh seeds.</p>
    </div>
    <div>
      <h4>Properties &amp; custom columns</h4>
      <p class="muted">Degrees, components, diameter, triangles, clustering – plus your own formulas such as <code>2*m/(n*(n-1))</code>.</p>
    </div>
    <div>
      <h4>Plots</h4>
      <p class="muted">Plot any property against any other, or compare degree distributions on log-log axes.</p>
    </div>
    <div>
      <h4>Export</h4>
      <p class="muted">Edge lists as zip, generator parameters as JSON (re-importable), tables as CSV, views as PNG.</p>
    </div>
  </section>
</div>

<style>
  .home {
    max-width: 1100px;
    margin: 0 auto;
    padding: 2.5rem 1.5rem 4rem;
    display: flex;
    flex-direction: column;
    gap: 2.5rem;
  }

  .hero {
    display: flex;
    gap: 2rem;
    align-items: center;
  }

  .hero img {
    width: 120px;
    flex-shrink: 0;
  }

  .hero h1 {
    font-size: 2rem;
    margin-bottom: 0.75rem;
  }

  .cta {
    display: inline-block;
    margin-top: 0.5rem;
    background: var(--accent-strong);
    color: #fff;
    text-decoration: none;
    font-weight: 600;
    padding: 0.6rem 1.1rem;
    border-radius: var(--radius);
  }

  .cta:hover {
    background: var(--accent);
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
    gap: 1rem;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 1.1rem;
    text-decoration: none;
    color: var(--text);
    transition: border-color 0.15s, transform 0.15s;
  }

  .card:hover {
    border-color: var(--accent);
    transform: translateY(-2px);
  }

  .card p {
    margin: 0;
    font-size: 0.9rem;
  }

  .badge {
    align-self: flex-start;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    padding: 0.15rem 0.5rem;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent);
  }

  .features {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
    gap: 1.5rem;
  }

  .features p {
    margin: 0.35rem 0 0;
    font-size: 0.9rem;
  }

  @media (max-width: 700px) {
    .hero {
      flex-direction: column;
      text-align: center;
    }
  }
</style>
