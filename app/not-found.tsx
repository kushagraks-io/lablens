import { Identity } from '../components/identity';
export default function NotFound() {
  return (
    <main className="site-width section">
      <Identity />
      <h1>Page not found</h1>
      <a className="button primary" href="/">
        Back to LabLens
      </a>
    </main>
  );
}
