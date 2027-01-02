import { useParams } from "react-router-dom";
import { MainLayout } from "../components/layout/MainLayout";
import { ChannelProfile } from "../components/channel/ChannelProfile";

function ChannelPage() {
  const { slug } = useParams();
  return (
    <MainLayout>
      <ChannelProfile key={slug} slug={slug} />
    </MainLayout>
  );
}

export default ChannelPage;
