// Inline SVG art of the today page, copied from the old markup (index.html ~1811-1828, ~1876-1890, ~1920).
// Colours are the old drawing's own (this file is an SVG asset, allowed raw colours by check-tokens).

/** The kite over the bottom of the home background (old .hm-bot). */
export function Kite() {
  const d0 = 'M862 132 C858 150 870 160 862 176 C854 192 868 202 860 218';
  return (
    <svg className="hm-kite" viewBox="0 0 984 1450" preserveAspectRatio="none" aria-hidden="true">
      <g className="swing">
        <path d="M829 215 Q848 176 862 134" fill="none" stroke="#efe8d8" strokeWidth="1.6" opacity="0.9" />
        <g className="wob">
          <g transform="translate(862 132) scale(1.55) translate(-862 -132)">
            <path d={d0} fill="none" stroke="#f2c14e" strokeWidth="3" strokeLinecap="round">
              <animate
                attributeName="d"
                dur="1.2s"
                repeatCount="indefinite"
                values={d0 + ';M862 132 C868 150 856 162 864 178 C872 194 856 204 866 220;' + d0}
              />
            </path>
            <path d="M862 62 L896 98 L862 134 L828 98Z" fill="#d6336c" />
            <path d="M862 62 L896 98 L862 98Z" fill="#f2c14e" />
            <path d="M862 98 L828 98 L862 134Z" fill="#f2c14e" />
            <path d="M862 62 L862 134 M832 94 Q862 82 892 94" fill="none" stroke="#6b2a2a" strokeWidth="2" />
            <path d="M856 134 L862 144 L868 134Z" fill="#d6336c" />
          </g>
        </g>
      </g>
    </svg>
  );
}
