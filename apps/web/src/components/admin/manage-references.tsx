import { useQuery } from "@tanstack/react-query";

import { AccountList } from "#/components/account/account-list.tsx";
import { AccountSection } from "#/components/account/account-section.tsx";
import { CaptureEditor } from "#/components/admin/capture-editor.tsx";
import { CaptureUpload } from "#/components/admin/capture-upload.tsx";
import { UploadList } from "#/components/admin/upload-list.tsx";
import { useORPC } from "#/lib/orpc.tsx";

/** Where an admin adds references and publishes, edits or deletes them. */
export const ManageReferences = () => {
  const orpc = useORPC();
  const list = useQuery(orpc.references.list.queryOptions());
  const captures = list.data?.references.filter(({ kind }) => kind === "capture");
  const prefabs = list.data?.references.filter(({ kind }) => kind === "prefab") ?? [];
  const models = list.data?.references.filter(({ kind }) => kind === "model") ?? [];

  return (
    <div className="divide-y divide-white/10">
      <AccountSection
        id="captures"
        title="Captures"
        description="Screenshots and recordings of games worth studying. Each starts as a draft."
      >
        <CaptureUpload />
        <AccountList
          query={list}
          items={captures}
          empty="No captures yet."
          failed="Couldn’t load the references."
        >
          {(capture) => <CaptureEditor key={capture.id} listed={capture} />}
        </AccountList>
      </AccountSection>
      {prefabs.length > 0 && (
        <UploadList
          id="prefabs"
          title="Prefabs"
          description="Ready-made code an agent copies into a game."
          query={list}
          references={prefabs}
        />
      )}
      {models.length > 0 && (
        <UploadList
          id="models"
          title="Models"
          description="Rigged 3D models an agent loads into a game."
          query={list}
          references={models}
        />
      )}
    </div>
  );
};
