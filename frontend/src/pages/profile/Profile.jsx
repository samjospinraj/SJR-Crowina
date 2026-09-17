import React, { useState } from "react";

import Header from "../../components/header/Header";
import Footer from "../../components/footer/Footer";

import ProfileSidebar from "../../components/profile/ProfileSidebar";

import PersonalInfo from "../../components/profile/PersonalInfo";
import AddressBook from "../../components/profile/AddressBook";
import AccountSummary from "../../components/profile/AccountSummary";
import SecuritySettings from "../../components/profile/SecuritySettings";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/profile/Profile.css";

const Profile = () => {
    const [activeTab, setActiveTab] = useState("personal");
    const [animationKey, setAnimationKey] = useState(0);

    /* =========================================================
       PROFILE CONTENT
    ========================================================= */

    const renderContent = () => {
        switch (activeTab) {
            case "personal":
                return <PersonalInfo />;

            case "address":
                return <AddressBook />;

            case "summary":
                return <AccountSummary />;

            case "security":
                return <SecuritySettings />;

            default:
                return <PersonalInfo />;
        }
    };

    /* =========================================================
       TAB CHANGE
    ========================================================= */

    const handleTabChange = (tab) => {
        if (!tab || tab === activeTab) {
            return;
        }

        setActiveTab(tab);
        setAnimationKey((previous) => previous + 1);

        /*
         * On mobile, move the user to the content area.
         */
        window.setTimeout(() => {
            if (window.innerWidth <= 768) {
                const content =
                    document.querySelector(".profile-content");

                if (content) {
                    content.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                    });
                }
            }
        }, 100);
    };

    /* =========================================================
       RENDER
    ========================================================= */

    return (
        <>
        <Header />
        <div className="profile-wrapper">

            {/* =================================================
                HEADER
            ================================================= */}

            


            {/* =================================================
                MAIN PROFILE PAGE
            ================================================= */}

            <main className="profile-page">

                <div className="profile-container">


                    {/* =================================================
                        PROFILE LAYOUT
                    ================================================= */}

                    <div className="profile-layout">

                        {/* =================================================
                            SIDEBAR
                        ================================================= */}

                        <aside className="profile-sidebar-wrapper">

                            <ProfileSidebar
                                activeTab={activeTab}
                                setActiveTab={handleTabChange}
                            />

                        </aside>


                        {/* =================================================
                            CONTENT
                        ================================================= */}

                        <section
                            className="profile-content"
                            aria-live="polite"
                        >

                            <div
                                key={animationKey}
                                className="profile-content-inner profile-content-animation"
                            >
                                {renderContent()}
                            </div>

                        </section>

                    </div>

                </div>

            </main>


            {/* =================================================
                FOOTER
            ================================================= */}

            

        </div>
        <Footer />
        </>
    );
};

export default Profile;