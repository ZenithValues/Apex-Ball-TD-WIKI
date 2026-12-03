import { useState } from 'react';
import { AdminImageDrop, AdminInput, AdminMessage, AdminSelect, EditorTitle } from './AdminParts';
import { SKIN_CATEGORIES } from '../../data/taxonomy';

/**
 * SkinEditor — unified single-card skin editor matching ContentEditor and Materials.
 */
export default function SkinEditor({ skin, note = '', onSave, onReset, saving }) {
  const [form, setForm] = useState({
    name: skin?.name || '',
    rarity: skin?.rarity || skin?.category || 'Normie',
    crate: skin?.crate || '',
    shiny: false,
    description: skin?.description || '',
    imageUrl: skin?.imageUrl || skin?.image_url || '',
  });
  const [imageFile, setImageFile] = useState(null);

  return (
    <section className="admin-editor card">
      <EditorTitle
        unit={{ slug: skin?.slug || 'new-skin', name: form.name || 'New Skin', rarity: form.rarity, imageUrl: form.imageUrl }}
        label={skin?.slug ? 'Editing Skin' : 'New Skin'}
        meta={`${form.rarity || 'Normie'} · Skin`}
        dirty={!!imageFile}
      />

      {note && <AdminMessage message={note} />}

      <AdminImageDrop
        file={imageFile}
        imageUrl={form.imageUrl}
        onChange={setImageFile}
        onClear={() => {
          setImageFile(null);
          setForm((p) => ({ ...p, imageUrl: '' }));
        }}
        label="Drop skin artwork here"
        buttonLabel="📸 Upload Skin"
        alt="Skin preview"
      />

      <div className="admin-form-grid">
        <AdminInput label="Skin Name" value={form.name} onChange={(v) => setForm((p) => ({ ...p, name: v }))} />
        <AdminSelect label="Rarity" value={form.rarity} onChange={(v) => setForm((p) => ({ ...p, rarity: v }))} options={SKIN_CATEGORIES} />
        <AdminInput label="Crate Assignment" value={form.crate} onChange={(v) => setForm((p) => ({ ...p, crate: v }))} />
        <label className="admin-field full">
          <span>Description</span>
          <textarea className="admin-textarea" rows={3} value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
        </label>
      </div>

      <div className="admin-actions">
        <button type="button" className="filled" onClick={() => onSave?.(form, imageFile)} disabled={saving}>
          {saving ? 'Saving…' : '💾 Save Skin'}
        </button>
        <button type="button" onClick={onReset}>🔄 Reset</button>
      </div>
    </section>
  );
}
