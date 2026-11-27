import { NavLink, useNavigate } from "react-router-dom";
import Icon from "../Icon";
import { useEffect, useRef, useState } from "react";
import HamburgerMenu from "../HamburgerMenu";
import { useDispatch, useSelector } from "react-redux";
import { deauthenticateUser } from "../../features/auth/authSlice";
import { useCreateAccountActivityMutation } from "../../features/api/accountActivitySlice";
import { baseAPI } from "../../features/api/_baseAPI";
import { clearSessionStorage } from "../../utils/authSession";
import Modal from "./Modal";

const Navbar = () => {
  const user = useSelector((state) => state.auth.user);

  const isSystemAdmin =
    user && (user.user_type === "SUPERADMIN" || user.role_label === "Admin");

  const [isMenuActive, setIsMenuActive] = useState(false);

  const [menuAnimate, setMenuAnimate] = useState("");

  const dispatch = useDispatch();

  const navigate = useNavigate();

  const [acctDropdownActive, setAcctDropdownActive] = useState(false);

  const [modalActive, setModalActive] = useState(false);

  const [logActivity, { isLoading: isSigningOut }] =
    useCreateAccountActivityMutation();

  const handleSignOut = async () => {
    if (isSigningOut) return;

    try {
      if (isSystemAdmin) {
        await logActivity({
          user_id: user.id,
          entry: "Logout",
          module: "Log Out",
        });
      }
    } catch {
      // activity logging must not prevent signing out
    }

    clearSessionStorage();
    dispatch(deauthenticateUser());
    dispatch(baseAPI.util.resetApiState());
    navigate("/", { replace: true });
  };

  const handleOpenMenu = () => {
    setIsMenuActive(!isMenuActive);
    setMenuAnimate(!isMenuActive ? "show-menu" : "hide-menu");
  };

  const handleAnimationEnd = (e) => {
    if (e.target.classList.contains("hide-menu")) {
      setMenuAnimate("");
    }
  };

  const dMenu = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (acctDropdownActive && !dMenu?.current?.contains(event.target)) {
        setAcctDropdownActive(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [acctDropdownActive]);

  return (
    <nav className="admin-navbar bg-white border-b-[2px] border-[#E5E5E5] h-[68px] flex-shrink-0  px-[20px] py-[16px]">
      <div className="flex justify-between items-center w-full">
        {/* LOGO */}
        <div className="h-[36px] flex items-center">
          <p className="prod-12 font-semibold text-gray-700">HealthPH+</p>
        </div>
        {/* NAVIGATION */}
        <div
          className={
            "navigation h-full hidden md:flex items-center ms-auto" +
            menuAnimate
          }
        >
          {/* SETTINGS */}
          <div className="features flex flex-col md:flex-row justify-center items-center md:h-full flex-shrink-0">
            <ul
              ref={dMenu}
              className={`nav-icons flex flex-col md:flex-row items-start ${
                acctDropdownActive ? "dropdown-active" : ""
              }`}
            >
              <li>
                <NavLink
                  to="/dashboard/help"
                  onClick={() => {
                    if (acctDropdownActive) {
                      setAcctDropdownActive(false);
                    }
                    if (isMenuActive) {
                      handleOpenMenu();
                    }
                  }}
                >
                  <Icon
                    iconName="Help"
                    height="20px"
                    width="20px"
                    className="icon"
                  />
                  <span>Help</span>
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/dashboard/settings"
                  onClick={() => {
                    if (acctDropdownActive) {
                      setAcctDropdownActive(false);
                    }
                    if (isMenuActive) {
                      handleOpenMenu();
                    }
                  }}
                >
                  <Icon
                    iconName="Settings"
                    height="20px"
                    width="20px"
                    className="icon"
                  />
                  <span>Settings</span>
                </NavLink>
              </li>
              <li className="!hidden md:!flex lg:!hidden">
                <a
                  className="cursor-pointer"
                  onClick={() => {
                    if (acctDropdownActive) {
                      setAcctDropdownActive(false);
                    }
                    handleOpenMenu();
                    setModalActive(true);
                  }}
                >
                  <Icon
                    iconName="Logout"
                    height="20px"
                    width="20px"
                    className="icon"
                  />
                  <span>Log Out</span>
                </a>
              </li>
            </ul>
            <div className="divider divider-horizontal md:divider-vertical my-[24px] md:my-0 mx-0 md:mx-[16px] lg:!h-[32px] bg-[#BCC5CE]"></div>
            <div className="account flex items-center justify-between w-full">
              <div className="flex flex-col items-start">
                <p className="prod-l3 font-medium text-gray-700">
                  {user["first_name"]} {user["last_name"]}
                </p>
                <p className="prod-l4 font-normal text-gray-500">
                  {user.user_type === "SUPERADMIN"
                    ? "SUPERADMIN"
                    : user.role_label || "USER"}
                </p>
              </div>
              <div
                className="icon-wrapper h-[36px] w-[36px] flex md:hidden lg:flex justify-center items-center ms-[16px] cursor-pointer"
                onClick={() => {
                  setModalActive(true);
                }}
              >
                <Icon
                  iconName="Logout"
                  height="20px"
                  width="20px"
                  className="icon"
                />
              </div>
              <div
                className={`icon-wrapper h-[36px] w-[36px] hidden md:flex lg:hidden justify-center items-center ms-[16px] cursor-pointer ${
                  acctDropdownActive ? "active" : ""
                }`}
                onClick={() => {
                  setAcctDropdownActive(!acctDropdownActive);
                }}
              >
                <Icon
                  iconName="ChevronDown"
                  height="20px"
                  width="20px"
                  className="icon"
                />
              </div>
            </div>
          </div>
        </div>

        <HamburgerMenu
          isMenuActive={isMenuActive}
          handleClick={handleOpenMenu}
          additionalClasses="block md:hidden"
        />

        <div
          className={`nav-backdrop md:!hidden  ${
            isMenuActive ? "active" : ""
          } ${menuAnimate} `}
          onAnimationEnd={handleAnimationEnd}
          onClick={handleOpenMenu}
        ></div>
      </div>

      {modalActive && (
        <Modal
          onConfirm={handleSignOut}
          onConfirmLabel="Sign Out"
          onLoading={isSigningOut}
          onLoadingLabel="Signing out..."
          onCancel={() => setModalActive(false)}
          heading="Are you sure you want to sign out?"
          content="You may be required to sign in again to HealthPH+."
          color="destructive"
        />
      )}
    </nav>
  );
};
export default Navbar;
