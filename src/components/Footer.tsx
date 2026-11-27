import { Link } from "@astryxdesign/core/Link";

export function Footer() {
  return (
    <footer className="footer">
      <div className="container footer__inner">
        <Link
          className="footer__copy"
          href="https://github.com/nianzhibai/91"
          target="_blank"
          rel="noopener noreferrer"
          color="secondary"
          type="supporting"
        >
          © {new Date().getFullYear()} 91
        </Link>
      </div>
    </footer>
  );
}
