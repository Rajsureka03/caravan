// Loaded only when the assistant is switched on, so the Studio itself opens fast (CopilotKit and its chat UI are large).
import { CopilotKitProvider } from '@copilotkit/react-core/v2';
import { Assistant } from './Assistant';

export default function AssistantPanel(props: Parameters<typeof Assistant>[0]) {
  return (
    <CopilotKitProvider runtimeUrl="/api/copilotkit" showDevConsole={false} enableInspector={false}>
      <Assistant {...props} />
    </CopilotKitProvider>
  );
}
