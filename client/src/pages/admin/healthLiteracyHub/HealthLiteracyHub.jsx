import useUrlTab from "../../../hooks/useUrlTab";
import Icon from "../../../components/Icon";
import ContentsAnalyticsTab from "./ContentsAnalyticsTab";
import ArticlesTab from "./ArticlesTab";
import InfographicsTab from "./InfographicsTab";
import VideosTab from "./VideosTab";
import { ILLUSTRATIONS } from "./healthLiteracyHelpers";

const TABS = [
  { id: "Articles", label: "Articles", Component: ArticlesTab },
  { id: "Videos", label: "Videos", Component: VideosTab },
  { id: "Infographics", label: "Infographics", Component: InfographicsTab },
  { id: "ContentsAnalytics", label: "Contents Analytics", Component: ContentsAnalyticsTab },
];

const HealthLiteracyHub = () => {
  const [activeTab, setActiveTab] = useUrlTab(
    "tab",
    TABS.map(({ id }) => id),
    "Articles",
  );
  const ActiveTabComponent =
    TABS.find((tab) => tab.id === activeTab)?.Component ?? ArticlesTab;

  return (
    <div className="flex flex-col gap-[10px]">
      <div>
        <h1 className="text-[24px] font-semibold text-gray-800">
          Health Literacy Hub
        </h1>
        <p className="text-[14px] text-gray-500">
          Access educational resources, multilingual content, and community
          insights to enhance your health knowledge.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-[10px] lg:grid-cols-3">
        {ILLUSTRATIONS.map((illustration) => (
          <section
            key={illustration.id}
            className="flex min-h-[96px] min-w-0 items-center gap-[12px] rounded-[12px] border border-[#E5E5E5] bg-white p-[14px]"
          >
            <div className="flex h-[32px] w-[32px] shrink-0 items-center justify-center" aria-hidden="true">
              <Icon
                iconName={illustration.icon}
                height="28px"
                width="28px"
                fill="none"
                stroke={illustration.iconColor}
              />
            </div>
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold leading-[20px] text-gray-800">
                {illustration.title}
              </h2>
              <p className="mt-[4px] text-[12px] leading-[18px] text-gray-500">
                {illustration.description}
              </p>
            </div>
          </section>
        ))}
      </div>

      <div className="bg-white rounded-[12px] border border-[#E5E5E5] p-[12px]">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-[8px] bg-[#F5F5F5] rounded-[10px] p-[6px]">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-[16px] py-[10px] rounded-[8px] text-sm font-medium transition ${
                activeTab === tab.id
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <ActiveTabComponent key={activeTab} />
    </div>
  );
};

export default HealthLiteracyHub;
