import { useEffect, useRef, useState } from 'react';
import { Folder, Globe, Building2, ArrowUpRight, Search, FileText, Upload, ArrowLeft, Link, Plus, Bug, ListChecks, Pencil } from 'lucide-react';
import { api } from '../api';
import { type Member, type Project, type Task, type Status, statuses } from '../types';
import { BoardCard } from './Board';
import type { BoardView } from '../useBoardPreferences';
import './projects.css';

type Props = {view: BoardView; busy: boolean; projects: Project[]; tasks: Task[]; members: Member[]; projectId: string;
  onEditProject: (project: Project) => void; onSelect: (id: string) => void; onEdit: (task: Task) => void; onAdd: (kind: "task" | "bug", status: Status) => void; onMove: (item: Task, status: Status) => void; movingIds: string[]};
type Doc = {id: string; name: string; created_at: string; uploader: string};
const categories = {internal: 'Internal Applications', public: 'Public Facing Applications'} as const;

function Documents({project}: {project: Project}) {
  const path = '/projects/' + project.id + '/documents';
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true;
    api<Doc[]>(path).then(rows => { if (active) setDocs(rows); })
      .catch(err => { if (active) setNotice(err.message); });
    return () => { active = false; };
  }, [path, version]);
  async function upload(file: File) {
    setBusy(true); setNotice('');
    try {
      if (file.size > 10 * 1024 * 1024) throw Error('Choose a document of 10 MB or smaller.');
      const res = await fetch('/api' + path + '?name=' + encodeURIComponent(file.name), {
        method: 'POST', headers: {'X-Traceboard-Request':'1'}, body: file
      });
      if (!res.ok) throw Error((await res.json()).detail || 'Upload failed.');
      setVersion(v => v + 1); setNotice('Uploaded ' + file.name);
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Upload failed.'); }
    finally { setBusy(false); }
  }
  return <section className="project-panel"><header><h2>Documents</h2>
    <button className="project-action" disabled={busy} onClick={() => fileInput.current?.click()}><Upload size={15}/>{busy ? 'Uploading…' : 'Upload document'}</button></header>
    <input hidden ref={fileInput} type="file" onChange={e => {const f = e.target.files?.[0]; if (f) void upload(f); e.target.value='';}}/>
    {notice && <p role="status">{notice}</p>}
    {docs === null ? <p>{notice ? 'Document list unavailable.' : 'Loading documents…'}</p> : !docs.length ? <p>Upload the first document to share it with the team.</p> : docs.map(d => {
      const href = '/api' + path + '/' + d.id;
      return <div className="project-doc" key={d.id}><FileText size={18}/><a href={href} download>{d.name}</a><small>{d.uploader} · {new Date(d.created_at).toLocaleDateString()}</small>
        <button aria-label={'Copy link to ' + d.name} onClick={() => navigator.clipboard.writeText(location.origin + href).then(() => setNotice('Link copied.')).catch(() => setNotice('Could not copy link.'))}><Link size={15}/></button></div>;
    })}
  </section>;
}

export function Projects({projects,tasks,members,projectId,onSelect,onEditProject,onEdit,onAdd,onMove,movingIds,view,busy}: Props) {
  const [selected, setSelected] = useState<Record<'task' | 'bug', Status>>({task: 'todo', bug: 'todo'});
  const [expanded, setExpanded] = useState<string[]>([]);
  const [query,setQuery] = useState('');

  const project = projects.find(p => p.id === projectId);
  const shared = tasks.filter(t => !t.private);
  if (project) {
    const items = shared.filter(t => t.project_id === project.id).sort((a,b) => Number(a.status === 'done') - Number(b.status === 'done'));
    return <div className="project-view"><button className="folder-back" onClick={() => onSelect('')}><ArrowLeft size={15}/> All projects</button>
      <div className="folder-heading"><h2><Folder/> {project.name}</h2>
      </div>
      <div className="project-columns">{(['task','bug'] as const).map(kind => {
        const rows = items.filter(t => (t.kind === 'bug') === (kind === 'bug'));
        const visible = rows.filter(item => item.status === selected[kind]);
        const label = kind === 'task' ? 'Tasks' : 'Bugs';
        return <section key={kind} className="project-panel work-panel" aria-label={label}>
          <header>{kind === 'task' ? <ListChecks size={19}/> : <Bug size={19}/>}
            <h2>{label}</h2><span>{rows.length}</span></header>
          <div className="view-tabs project-section-status" role="group" aria-label={label + ' by status'}>
            {statuses.map(status => (
              <button key={status.id} type="button" aria-pressed={selected[kind] === status.id}
                className={selected[kind] === status.id ? 'active' : ''}
                onClick={() => setSelected(previous => ({...previous, [kind]: status.id}))}>
                {status.label} <span>{rows.filter(item => item.status === status.id).length}</span>
              </button>
            ))}
          </div>
          <div className="work-deck">{visible.map(item =>
            <BoardCard key={item.id} task={item} projectCard projects={projects} members={members}
              busy={busy} movingIds={movingIds} view={view} expanded={expanded.includes(item.id)}
              onToggle={() => setExpanded(ids => ids.includes(item.id) ? ids.filter(id => id !== item.id) : [...ids, item.id])}
              onEdit={onEdit} onMove={onMove}/>)}
            {!visible.length && <p>No {label.toLowerCase()} in this view.</p>}
            <button className="work-add" onClick={() => onAdd(kind, selected[kind])}><Plus size={16}/>Add {kind}</button>
          </div>
        </section>;
      })}</div><Documents key={project.id} project={project}/></div>;
  }
  return <div className="project-view"><label className="search-box"><Search size={16}/><input aria-label="Find a project" placeholder="Find a project…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <div className="project-columns">{(Object.keys(categories) as Array<keyof typeof categories>).map(cat => {
      const group = projects.filter(p => (p.category || 'internal') === cat && p.name.toLowerCase().includes(query.trim().toLowerCase()));
      return <section className={'project-panel directory '+cat} key={cat}><header>{cat === 'internal' ? <Building2/> : <Globe/>}<h2>{categories[cat]}</h2><span>{group.length}</span></header>
        {group.map(p => {
          const open = shared.filter(t => t.project_id === p.id && t.status !== 'done');
          const bugs = open.filter(t => t.kind === 'bug').length;
          const taskCount = open.length - bugs;
          return <div className="directory-entry" key={p.id}><button className="folder-entry" onClick={()=>onSelect(p.id)}><span className="folder-icon"><Folder/></span><span><strong>{p.name}</strong><small>{taskCount} open {taskCount === 1 ? 'task' : 'tasks'} · {bugs} open {bugs === 1 ? 'bug' : 'bugs'}</small></span><ArrowUpRight size={16}/></button>
            <button className="directory-edit icon-button" title={'Edit ' + p.name} aria-label={'Edit ' + p.name} onClick={() => onEditProject(p)}><Pencil size={16}/></button>
          </div>;
        })}{!group.length && <p>{query ? 'No matching projects.' : 'No applications in this category yet.'}</p>}</section>;
    })}</div></div>;
}





