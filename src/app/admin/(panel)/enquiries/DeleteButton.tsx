'use client';
import Icon from '../Icon';
import s from '../../admin.module.css';

// Deleting can't be undone, so it asks first.
export default function DeleteButton() {
  return (
    <button className={`${s.btn} ${s.danger} ${s.small}`} aria-label="Delete this enquiry"
      onClick={(e) => { if (!confirm('Delete this enquiry for good? Use this when someone asks you to delete their data.')) e.preventDefault(); }}>
      <Icon name="trash" size={14} />
    </button>
  );
}
