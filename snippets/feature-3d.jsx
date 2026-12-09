export const FeatureHero3D = ({
  scene = "prism",
  badge = "B-Bot Hub",
  tag = "",
  title,
  description,
  stats = [],
  primaryLabel = "",
  primaryHref = "",
  secondaryLabel = "",
  secondaryHref = "",
}) => (
  <div className="bbot-3d-hero not-prose">
    <div
      className={`bbot-3d-stage bbot-3d-bg-${scene}`}
      data-bbot-3d={scene}
      data-bbot-3d-align="hero"
    />
    <div className="bbot-3d-hero-scrim" aria-hidden="true" />
    <div className="bbot-3d-hero-body">
      <div className="bbot-3d-hero-meta">
        <span className="bbot-3d-pill">
          <span className="bbot-3d-pill-dot" aria-hidden="true" />
          {badge}
        </span>
        {tag ? <span className="bbot-3d-tag">{tag}</span> : null}
      </div>
      <h2 className="bbot-3d-hero-title">{title}</h2>
      <p className="bbot-3d-hero-lead">{description}</p>
      {stats && stats.length > 0 ? (
        <div className="bbot-3d-stats">
          {stats.map((item) => (
            <div key={item.label} className="bbot-3d-stat">
              <span className="bbot-3d-stat-label">{item.label}</span>
              <span className="bbot-3d-stat-value">{item.value}</span>
            </div>
          ))}
        </div>
      ) : null}
      {primaryLabel || secondaryLabel ? (
        <div className="bbot-3d-actions">
          {primaryLabel && primaryHref ? (
            <a className="bbot-3d-btn-primary" href={primaryHref}>
              {primaryLabel}
              <span aria-hidden="true">→</span>
            </a>
          ) : null}
          {secondaryLabel && secondaryHref ? (
            <a className="bbot-3d-btn-ghost" href={secondaryHref}>
              {secondaryLabel}
              <span aria-hidden="true">↗</span>
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  </div>
);

export const FeatureBanner3D = ({
  scene = "prism",
  badge = "Feature",
  title,
  description,
}) => (
  <div className="bbot-3d-banner not-prose">
    <div
      className={`bbot-3d-stage bbot-3d-bg-${scene}`}
      data-bbot-3d={scene}
      data-bbot-3d-align="hero"
    />
    <div className="bbot-3d-hero-scrim" aria-hidden="true" />
    <div className="bbot-3d-banner-body">
      <span className="bbot-3d-pill">
        <span className="bbot-3d-pill-dot" aria-hidden="true" />
        {badge}
      </span>
      <div className="bbot-3d-banner-title">{title}</div>
      <p className="bbot-3d-banner-lead">{description}</p>
    </div>
  </div>
);

export const FeatureGrid3D = ({ children }) => (
  <div className="bbot-3d-grid not-prose">{children}</div>
);

export const FeatureCard3D = ({
  scene = "prism",
  badge = "",
  category = "",
  title,
  description,
  metric = "",
  cta = "Explore",
  href = "#",
}) => (
  <a className="bbot-3d-card" href={href}>
    <div className="bbot-3d-card-media">
      <div
        className={`bbot-3d-stage bbot-3d-bg-${scene}`}
        data-bbot-3d={scene}
        data-bbot-3d-align="center"
      />
      {badge ? <span className="bbot-3d-card-badge">{badge}</span> : null}
    </div>
    <div className="bbot-3d-card-content">
      {category ? <div className="bbot-3d-card-meta">{category}</div> : null}
      <h3 className="bbot-3d-card-title">{title}</h3>
      <p className="bbot-3d-card-desc">{description}</p>
      <div className="bbot-3d-card-footer">
        <span className="bbot-3d-card-metric">{metric}</span>
        <span className="bbot-3d-card-link">
          {cta} <span aria-hidden="true">↗</span>
        </span>
      </div>
    </div>
  </a>
);
