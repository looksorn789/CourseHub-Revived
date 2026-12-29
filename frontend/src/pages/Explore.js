import React from "react";
import { MainLayout } from "../components/layout/MainLayout";
import ForumGrid from "../components/layout/ForumGrid";
import { CreateChannelModal } from "../components/channel/CreateChannelModal";

function Explore() {
  return (
    <MainLayout>
      <div className="flex min-h-10 items-center justify-between gap-3 px-4 pt-5">
        <h1 className="text-2xl font-bold text-gray-900">Explore</h1>
        {/* From lg up the left sidebar already shows this button. */}
        <div className="shrink-0 lg:hidden">
          <CreateChannelModal />
        </div>
      </div>
      <ForumGrid />
    </MainLayout>
  );
}

export default Explore;
