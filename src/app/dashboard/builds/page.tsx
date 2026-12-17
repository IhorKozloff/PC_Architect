import { listBuilds } from './data';
import { BuildList } from './BuildList';

export default async function BuildsPage() {
  return <BuildList builds={await listBuilds()} />;
}
