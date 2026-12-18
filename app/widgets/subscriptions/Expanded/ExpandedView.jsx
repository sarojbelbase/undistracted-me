import { useMemo, useRef, useState } from 'react';
import { CreditCard2FrontFill, Grid3x3GapFill, PauseCircleFill, PlayCircleFill } from '../../../icons';
import { ExpandedShell } from '../../../components/ui/expanded/ExpandedShell';
import { SearchToolbar } from '../../../components/ui/expanded/SearchToolbar';
import { RailItem } from '../../../components/ui/expanded/RailItem';
import { RailFooter } from '../../../components/ui/expanded/RailFooter';
import { ListPanel, ListPanelRow } from '../../../components/ui/ListPanel';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Button } from '../../../components/ui/Button';
import { useSubscriptions } from '../useSubscriptions';
import { removeSubWithUndo } from '../removeWithUndo';
import { Avatar } from '../Avatar';
import { EMPTY_STATES } from '../../../constants/emptyStates';
import { CYCLE_MAP, computeRows, fmtMoney, formatIn } from '../utils';
import dayjs from 'dayjs';

const PAGE_SIZE = 50;

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'paused', label: 'Paused' },
];

/** Expanded view: full manage list with search and a status rail. */
export const ExpandedView = ({ onClose, onAdd, onEdit, settings }) => {
  const { items, hydrated } = useSubscriptions();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const searchRef = useRef(null);
  const debounceRef = useRef(null);

  const rows = useMemo(() => computeRows(items, dayjs()), [items]);

  const filtered = useMemo(() => {
    let list = rows;
    if (filter === 'active') list = list.filter((r) => !r.paused);
    if (filter === 'paused') list = list.filter((r) => r.paused);
    const q = debouncedQuery.trim().toLowerCase();
    if (q) list = list.filter((r) => r.name.toLowerCase().includes(q));
    return list;
  }, [rows, filter, debouncedQuery]);

  const paged = filtered.slice(0, visible);
  const hasMore = filtered.length > visible;

  const counts = useMemo(
    () => ({
      all: rows.length,
      active: rows.filter((r) => !r.paused).length,
      paused: rows.filter((r) => r.paused).length,
    }),
    [rows],
  );

  const renderEmpty = () => {
    if (debouncedQuery.trim()) {
      return (
        <EmptyState
          icon={<CreditCard2FrontFill size={18} />}
          title={EMPTY_STATES.subscriptions.search.title}
          text={EMPTY_STATES.subscriptions.search.text}
          action={
            <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setDebouncedQuery(''); }}>
              Clear search
            </Button>
          }
        />
      );
    }
    return (
      <EmptyState
        icon={<CreditCard2FrontFill size={18} />}
        title={EMPTY_STATES.subscriptions.empty.title}
        text={EMPTY_STATES.subscriptions.empty.text}
        action={
          <Button variant="primary" size="sm" onClick={onAdd}>
            Add subscription
          </Button>
        }
      />
    );
  };

  const rail = (
    <div className="pocket-rail" aria-label="Subscription filter">
      <div className="pocket-rail__group">
        {FILTERS.map((f) => (
          <RailItem
            key={f.id}
            active={filter === f.id}
            onClick={() => { setFilter(f.id); setVisible(PAGE_SIZE); }}
            icon={f.id === 'all' ? <Grid3x3GapFill size={13} /> : f.id === 'active' ? <PlayCircleFill size={13} /> : <PauseCircleFill size={13} />}
            label={f.label}
            count={counts[f.id]}
          />
        ))}
      </div>
      <RailFooter />
    </div>
  );

  return (
    <ExpandedShell
      ariaLabel="Subscriptions"
      icon={<CreditCard2FrontFill size={14} />}
      title="Subscriptions"
      count={rows.length}
      onClose={onClose}
      searchRef={searchRef}
      rail={rail}
      settings={settings}
      toolbar={
        <SearchToolbar
          query={query}
          onQueryChange={(v) => {
            setQuery(v);
            setVisible(PAGE_SIZE);
            // 120ms debounce (matches Pocket).
            if (debounceRef.current) clearTimeout(debounceRef.current);
            debounceRef.current = setTimeout(() => setDebouncedQuery(v), 120);
          }}
          onClear={() => { setQuery(''); setDebouncedQuery(''); setVisible(PAGE_SIZE); }}
          onAdd={onAdd}
          title="Subscriptions"
          count={`${filtered.length} total`}
          placeholder="Search subscriptions"
          searchRef={searchRef}
          addLabel="Add"
        />
      }
      bodyClassName=""
    >
      {!hydrated ? null : paged.length === 0 ? renderEmpty() : (
        <>
          <ListPanel
            items={paged}
            renderItem={(row) => (
              <ListPanelRow
                key={row.id}
                avatar={<Avatar sub={row} size="lg" />}
                title={row.name}
                meta={[
                  `${fmtMoney(row.amount, row.currency)}/${CYCLE_MAP[row.cycle]?.per}`,
                  { text: row.paused ? 'paused' : `next ${row.next.format('D MMM')}`, accent: true },
                ]}
                label={row.paused ? 'Paused' : formatIn(row.daysAway)}
                onClick={() => onEdit(row.id)}
                onEdit={() => onEdit(row.id)}
                onDelete={() => removeSubWithUndo(row.id)}
              />
            )}
          />
          {hasMore && (
            <Button variant="ghost" size="sm" onClick={() => setVisible((v) => v + PAGE_SIZE)} style={{ width: '100%' }}>
              Load more
            </Button>
          )}
        </>
      )}
    </ExpandedShell>
  );
};
