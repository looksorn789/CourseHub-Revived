import { MainLayout } from "../components/layout/MainLayout";
import ChannelDirectory from "../components/channel/ChannelDirectory";
import { CreateChannelModal } from "../components/channel/CreateChannelModal";

function Explore() {
  return (
    <MainLayout>
      <div className="mb-4 flex items-center justify-between gap-3 px-4 pt-8 sm:pt-10">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-green-900 sm:text-4xl">Explore</h1>
        {/* From lg up the left sidebar already shows this button. */}
        <div className="shrink-0 lg:hidden">
          <CreateChannelModal />
        </div>
      </div>
      <ChannelDirectory />
    </MainLayout>
  );
}

export default Explore;
