import { iconText as __iconText } from "../IconText";import { useState } from 'react';
import Dropdown from '../Dropdown';
import CreateUnitPage from './CreateUnitPage';
import CreateMaterialForm from './CreateMaterialForm';
import CreateItemForm from './CreateItemForm';

// CREATE HUB, the main creation page for WIKI editors. Everything created
// here is a REAL entity (no "custom" concept) and behaves like the built-ins.

const TABS = [
{ id: 'unit', icon: '⚔️', label: 'Create Unit' },
{ id: 'material', icon: '🧪', label: 'Create Material' },
{ id: 'item', icon: '📦', label: 'Gamepass / Artifact / Crate' }];


const SUBTITLES = {
  unit: 'Adds a real unit, WIKI page, shiny variant, Values entry and search, exactly like the built-ins.',
  material: 'Adds a real material, its own separate system, never a unit and never a shiny variant.',
  item: 'Create or edit a Gamepass, Artifact (keys included), Crate, or Material.'
};

export default function CreateHub(props) {
  const [tab, setTab] = useState('unit');

  return (
    <section className="admin-editor card create-unit-page">
      <p className="admin-kicker">Creation</p>
      <h2>{__iconText("\u2728")} Create</h2>
      <div className="admin-create-picker">
        <label className="admin-field">
          <span>What are you creating?</span>
          <Dropdown
            value={tab}
            onChange={setTab}
            ariaLabel="Choose what to create"
            options={TABS.map((t) => ({ value: t.id, label: `${t.icon} ${t.label}` }))}
          />
        </label>
      </div>
      <p className="admin-muted">{SUBTITLES[tab]}</p>
      {tab === 'unit' && <CreateUnitPage {...props} embedded />}
      {tab === 'material' && <CreateMaterialForm session={props.session} onCreate={props.onCreateMaterial} saving={props.saving} existingSlugs={props.materialSlugs} />}
      {tab === 'item' && <CreateItemForm />}
    </section>);

}
