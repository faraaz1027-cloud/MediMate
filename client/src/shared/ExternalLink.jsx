import Icon from "./Icon.jsx";

// A link to another website. It opens in a new tab.
export default function ExternalLink({ href, children, asButton = false }) {
  return (
    <a
      className={asButton ? "button button-secondary" : "text-link"}
      href={href}
      target="_blank"
      rel="noreferrer"
    >
      {children}
      <Icon name="external" size={16} />
    </a>
  );
}
