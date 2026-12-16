import { tr } from "@/lib/i18nText";
// Update this page (the content is just a fallback if you fail to update the page)

const Index = () => {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">{tr("Welcome to Your Blank App")}</h1>
        <p className="text-xl text-muted-foreground">{tr("Start building your amazing project here!")}</p>
      </div>
    </div>
  );
};

export default Index;
