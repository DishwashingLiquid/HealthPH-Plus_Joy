import useUrlTab from "../../../hooks/useUrlTab";
import Icon from "../../../components/Icon";
import AnalyticsTab from "./AnalyticsTab";
import ArticlesTab from "./ArticlesTab";
import InfographicsTab from "./InfographicsTab";
import VideosTab from "./VideosTab";
import { ILLUSTRATIONS } from "./healthLiteracyHelpers";

const TABS = [
  { id: "Articles", label: "Articles", Component: ArticlesTab },
  { id: "Videos", label: "Videos", Component: VideosTab },
  { id: "Infographics", label: "Infographics", Component: InfographicsTab },
  { id: "HealthLiteracyAnalytics", label: "Analytics", Component: AnalyticsTab },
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

      <div className="grid grid-cols-1 gap-[10px] md:grid-cols-3">
        {ILLUSTRATIONS.map((illustration) => (
          <div
            key={illustration.id}
            className="flex min-h-[182px] flex-col items-center justify-center rounded-[10px] bg-[#F8FAFC] px-[20px] py-[20px] text-center"
          >
            <Icon
              iconName={illustration.icon}
              height="44px"
              width="44px"
              fill="none"
              stroke={illustration.iconColor}
            />
            <h3 className="mt-[12px] text-[18px] font-semibold leading-[24px] text-gray-900">
              {illustration.title}
            </h3>
            <p className="mt-[8px] max-w-[390px] text-[16px] leading-[24px] text-[#5B7194]">
              {illustration.description}
            </p>
          </div>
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
