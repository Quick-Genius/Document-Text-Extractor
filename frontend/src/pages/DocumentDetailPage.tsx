import { useParams } from 'react-router-dom';
import { DocumentDetail } from '../components/detail/DocumentDetail';

export function DocumentDetailPage() {
  const { id } = useParams<{ id: string }>();
  if (!id) return null;
  return <DocumentDetail documentId={id} />;
}
