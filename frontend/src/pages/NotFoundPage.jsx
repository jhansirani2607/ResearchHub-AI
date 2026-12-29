import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Button, Card, CardContent, EmptyState } from '../components/ui/index.js';

export function NotFoundPage() {
  return (
    <Card>
      <CardContent>
        <EmptyState
          icon={Compass}
          title="Page not found"
          description="The route you requested does not exist in ResearchHub AI. Use the sidebar or return to the Dashboard."
          action={
            <Link to="/">
              <Button variant="primary" size="sm" icon={ArrowLeft}>
                Go to Dashboard
              </Button>
            </Link>
          }
        />
      </CardContent>
    </Card>
  );
}
