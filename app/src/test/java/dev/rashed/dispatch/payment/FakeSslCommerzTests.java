package dev.rashed.dispatch.payment;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import dev.rashed.dispatch.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** The local payment page answers anyone, so it must not call back, or link to, anything but this API (step 5.6). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class FakeSslCommerzTests {

    private static final String OWN = "http://localhost:8080/api/payments/sslcommerz/";

    @Autowired
    MockMvc mvc;

    @Test
    void sessionWithThisApisCallbacksIsCreated() throws Exception {
        session(OWN + "ipn", OWN + "success").andExpect(jsonPath("$.status").value("SUCCESS"));
    }

    @Test
    void notificationToAnyOtherAddressIsRefused() throws Exception {
        // Server-side request forgery: the server would POST to an internal address for an anonymous caller
        session("http://127.0.0.1:9911/internal-only", OWN + "success")
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.failedreason").value("ipn_url must be one of this API's payment callbacks"));
        // A look-alike host that merely starts with the same characters
        session("http://localhost:8080.example.com/api/payments/sslcommerz/ipn", OWN + "success")
                .andExpect(jsonPath("$.status").value("FAILED"));
    }

    @Test
    void scriptUrlForTheBrowserIsRefused() throws Exception {
        // The pay page auto-submits a form to success_url: javascript: would run on this API's origin
        session(OWN + "ipn", "javascript:alert(document.domain)")
                .andExpect(jsonPath("$.status").value("FAILED"));
    }

    private ResultActions session(String ipnUrl, String successUrl) throws Exception {
        return mvc.perform(post("/fake-sslcommerz/gwprocess/v4/api.php")
                .param("store_id", "dispatch-fake")
                .param("store_passwd", "dispatch-fake")
                .param("tran_id", "T1")
                .param("total_amount", "100.00")
                .param("currency", "BDT")
                .param("product_name", "test")
                .param("ipn_url", ipnUrl)
                .param("success_url", successUrl)
                .param("fail_url", OWN + "fail")
                .param("cancel_url", OWN + "cancel"));
    }
}
