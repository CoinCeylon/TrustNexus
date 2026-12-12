import { LinkButton } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl py-8">
      <Card>
        <CardHeader
          title="Page Not Found"
          subtitle="The requested TrueCircuit page does not exist."
        />
        <CardBody className="space-y-4">
          <p className="text-sm text-slate-600">
            Use the navigation bar or return to the overview page to continue.
          </p>
          <LinkButton href="/" variant="primary" size="sm">
            Go to TrueCircuit Overview
          </LinkButton>
        </CardBody>
      </Card>
    </div>
  );
}
