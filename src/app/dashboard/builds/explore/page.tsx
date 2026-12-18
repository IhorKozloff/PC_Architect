import { BuildList } from '../BuildList';
import { listBuilds } from '../data';

export default async function ExploreBuildsPage() {
  return <BuildList explore builds={await listBuilds('explore')} />;
}
