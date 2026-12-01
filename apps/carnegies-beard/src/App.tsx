import { useCallback, useEffect, useMemo, useState } from 'react';
import { createProject, renameProject, type Project } from './domain/tree';
import { localRepository } from './storage/repository';
import { Breakdown } from './ui/Breakdown';
import { ProjectList } from './ui/ProjectList';

// Routes live in the hash: #/ = list, #/p/<projectId>/<nodeId> = breakdown.
type Route = { page: 'list' } | { page: 'project'; projectId: string; nodeId: string | null };

function parse(hash: string): Route {
  const m = hash.match(/^#\/p\/([^/]+)(?:\/([^/]+))?/);
  return m ? { page: 'project', projectId: decodeURIComponent(m[1]), nodeId: m[2] ? decodeURIComponent(m[2]) : null } : { page: 'list' };
}

function go(route: Route) {
  location.hash = route.page === 'list' ? '#/' : `#/p/${route.projectId}${route.nodeId ? '/' + route.nodeId : ''}`;
}

export function App() {
  const repo = useMemo(localRepository, []);
  const [projects, setProjects] = useState<Record<string, Project>>(() => repo.loadAll());
  const [route, setRoute] = useState<Route>(() => parse(location.hash));

  useEffect(() => {
    const onHash = () => setRoute(parse(location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const put = useCallback((p: Project) => {
    repo.save(p);
    setProjects((all) => ({ ...all, [p.id]: p }));
  }, [repo]);

  if (route.page === 'project') {
    const project = projects[route.projectId];
    if (!project) {
      go({ page: 'list' });
      return null;
    }
    // A node that no longer exists (deleted, or a stale link) falls back to the origin.
    const nodeId = route.nodeId && project.nodes[route.nodeId] ? route.nodeId : project.originId;
    return (
      <Breakdown project={project} currentId={nodeId} onChange={put}
        onNavigate={(id) => go({ page: 'project', projectId: project.id, nodeId: id })}
        onExit={() => go({ page: 'list' })} />
    );
  }

  return (
    <ProjectList projects={projects}
      onCreate={(name, origin) => { const p = createProject(name, origin); put(p); go({ page: 'project', projectId: p.id, nodeId: null }); }}
      onRename={(id, name) => put(renameProject(projects[id], name))}
      onDelete={(id) => { repo.remove(id); setProjects(({ [id]: _, ...rest }) => rest); }}
      onOpen={(id) => go({ page: 'project', projectId: id, nodeId: null })} />
  );
}
