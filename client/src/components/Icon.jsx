export default function Icon({ name, size = 18, className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`icon ${className}`.trim()}
      style={{
        '--icon-image': `url("/icons/${name}.svg")`,
        width: `${size}px`,
        height: `${size}px`,
      }}
    />
  );
}
